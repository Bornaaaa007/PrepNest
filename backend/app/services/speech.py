"""Speech analysis for one answer: transcript from the speech service plus speech metrics.

Used by POST /session/{id}/answer through analysis.py. It never breaks the interview: if speech-to-text is
switched off (STT_ENABLED=false), not configured (STT_URL empty), or the service fails, analyse() returns
None and the answer falls back to the fixed stub transcript.

Metrics (API contract, SpeechMetrics)
  wpm               words / minutes from the first to the last word (null under 3 s or 3 words)
  fillers           English and Bangla filler words (fillers.py)
  pauses            silences over 2 s between the first and the last word. The speech service measures
                    silences from the audio itself, because Whisper often stretches the word before a
                    pause over the gap; word-timestamp gaps are the fallback.
  longest_pause_sec longest silence or gap inside the answer
  grammar_*         English only, LanguageTool public API (grammar.py); null for Bangla or when it fails
"""
from __future__ import annotations

from .. import config
from ..logging_setup import get_logger
from ..schemas import Pause, Question, SpeechMetrics
from . import grammar, stt, stt_hints
from .fillers import count_fillers

PAUSE_SEC = 2.0  # the contract counts pauses longer than 2 seconds
log = get_logger("speech")


def warmup() -> None:
    """Logged once at server start."""
    if not config.STT_ENABLED:
        log.info("speech-to-text OFF (STT_ENABLED=false): answers get the stub transcript")
    elif not config.STT_URL:
        log.info("speech-to-text not configured (STT_URL empty): answers get the stub transcript")
    else:
        log.info("speech-to-text via %s", config.STT_URL)


def _inner_gaps(result: dict, words: list[dict]) -> list[tuple[float, float]]:
    """Quiet stretches inside the answer (leading and trailing silence is not a pause)."""
    if not words:
        return []
    first, last = words[0]["start"], words[-1]["end"]
    silences = result.get("silences")
    if silences is not None:
        gaps = [(max(a, first), min(b, last)) for a, b in silences]
    else:
        gaps = [(words[i]["end"], words[i + 1]["start"]) for i in range(len(words) - 1)]
    return [(a, b) for a, b in gaps if b > a]


def metrics_from(result: dict, language: str) -> tuple[str, SpeechMetrics]:
    """Turns the speech service output into the transcript text and the SpeechMetrics of the API contract."""
    words = result.get("words") or []
    text = (result.get("text") or " ".join(w["word"] for w in words)).strip()
    word_count = len(words) or len(text.split())
    gaps = _inner_gaps(result, words)
    pauses = [Pause(start=round(a, 2), end=round(b, 2)) for a, b in gaps if b - a > PAUSE_SEC]
    longest = max((b - a for a, b in gaps), default=0.0)
    span = (words[-1]["end"] - words[0]["start"]) if words else 0.0
    wpm = round(word_count / (span / 60), 1) if span >= 3 and word_count >= 3 else None
    fillers = count_fillers(text, language)
    return text, SpeechMetrics(
        duration_sec=round(float(result.get("duration") or 0), 1),
        word_count=word_count,
        wpm=wpm,
        filler_count=sum(fillers.values()),
        fillers=fillers,
        pause_count=len(pauses),
        longest_pause_sec=round(longest, 1),
        pauses=pauses,
    )


async def analyse(data: bytes, filename: str | None, language: str, question: Question | None = None) -> dict | None:
    """Transcribe one uploaded clip. Returns {"transcript", "metrics", "quality"}, or None to use the stub transcript.

    question: the question being answered. Its keywords go to Whisper as a spelling hint, and tech words in the
    transcript are written the standard way afterwards (stt_hints.py). Optional: without it nothing changes."""
    try:
        prompt = stt_hints.hint_prompt(question, language) if question is not None else None
    except Exception as e:  # noqa: BLE001  a hint must never cost the transcript
        log.warning("no speech hint (%s: %s)", type(e).__name__, e)
        prompt = None
    try:
        result = await stt.transcribe(data, filename or "answer.webm", language, prompt)
        if result is None:
            return None
        text, metrics = metrics_from(result, language)
        text = stt_hints.fix_terms(text, language, question)
    except Exception as e:  # broken reply from the speech service: never break the interview, use the stub
        log.warning("speech service reply could not be used (%s: %s): stub transcript", type(e).__name__, e)
        return None
    if metrics.word_count:
        g = await grammar.check(text, language)
        if g is not None:
            metrics = metrics.model_copy(update={
                "grammar_errors_per_100_words": g.per_100_words, "grammar_score": g.score, "grammar_tip": g.tip,
            })
    log.info(
        "%s %.1fs -> %d words | wpm=%s fillers=%d pauses=%d longest=%.1fs grammar=%s | \"%s\"", language,
        metrics.duration_sec, metrics.word_count, metrics.wpm, metrics.filler_count, metrics.pause_count,
        metrics.longest_pause_sec, metrics.grammar_score, text[:90],
    )
    return {"transcript": text, "metrics": metrics, "quality": result.get("quality") or {}}
