"""
Real speech analysis for one answer: Whisper transcript plus speech metrics (words, pace, fillers, pauses).

Used by POST /session/{id}/answer. It never breaks the interview: if speech-to-text is switched off, not installed,
or fails on a clip, analyse() returns None and the endpoint falls back to the fixed stub transcript. Every outcome
prints one [stt] line in the backend terminal.

Setup (once):  pip install -r requirements-ml.txt   and install ffmpeg (browsers record webm/opus, which needs it).
Switch off:    STT_ENABLED=false in backend/.env
"""
import asyncio
import os
import tempfile
import threading
import time

from .. import config
from ..schemas import Pause, SpeechMetrics
from .fillers import count_fillers

PAUSE_SEC = 2.0  # the contract counts pauses longer than 2 seconds

_lock = threading.Lock()
_loaded = False
_stt = None


def log(*parts) -> None:
    print("[stt]", *parts, flush=True)


def _load():
    """Import stt.py once. It loads the Whisper model when imported (the first run downloads about 460 MB)."""
    global _loaded, _stt
    with _lock:
        if not _loaded:
            _loaded = True
            try:
                started = time.time()
                from . import stt  # noqa: WPS433 (heavy import on purpose, only when speech-to-text is on)

                _stt = stt
                log(f"Whisper ready (loaded in {time.time() - started:.1f}s)")
            except Exception as e:  # missing packages, no internet for the first download, out of memory...
                log(f"NOT AVAILABLE, answers will get the stub transcript: {type(e).__name__}: {e}")
                log("fix: pip install -r requirements-ml.txt  (and install ffmpeg)")
        return _stt


def warmup() -> None:
    """Called in a background thread at server start so the first answer is not slow."""
    if config.STT_ENABLED:
        _load()
    else:
        log("OFF (STT_ENABLED=false): answers get the stub transcript")


def metrics_from(result: dict, language: str) -> tuple[str, SpeechMetrics]:
    """Turns stt.transcribe() output into the transcript text and the SpeechMetrics of the API contract."""
    words = result.get("words") or []
    text = (result.get("text") or " ".join(w["word"] for w in words)).strip()
    word_count = len(words) or len(text.split())
    gaps = [(words[i]["end"], words[i + 1]["start"]) for i in range(len(words) - 1)]
    gaps = [(a, b) for a, b in gaps if b > a]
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


async def analyse(data: bytes, filename: str | None, language: str) -> dict | None:
    """Transcribe one uploaded clip. Returns {"transcript", "metrics"}, or None to use the stub transcript."""
    if not config.STT_ENABLED:
        return None
    stt = await asyncio.to_thread(_load)
    if stt is None:
        return None
    suffix = os.path.splitext(filename or "")[1] or ".webm"
    fd, path = tempfile.mkstemp(suffix=suffix)
    try:
        with os.fdopen(fd, "wb") as f:
            f.write(data)
        started = time.time()
        result = await asyncio.to_thread(stt.transcribe, path, language)
        text, metrics = metrics_from(result, language)
        log(
            f"{language} {metrics.duration_sec}s audio -> {metrics.word_count} words in {time.time() - started:.1f}s "
            f"| wpm={metrics.wpm} fillers={metrics.filler_count} pauses={metrics.pause_count} | \"{text[:90]}\""
        )
        return {"transcript": text, "metrics": metrics}
    except Exception as e:  # unreadable audio (ffmpeg missing?), model error...
        log(f"FAILED on this clip, using the stub transcript: {type(e).__name__}: {e}")
        return None
    finally:
        try:
            os.unlink(path)
        except OSError:
            pass
