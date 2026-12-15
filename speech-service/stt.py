"""Speech to text with word timestamps, for English and Bangla, both through faster-whisper on CPU.

    transcribe("answer.webm", "en") -> {
        "text": "...", "words": [{"word", "start", "end"}], "duration": 31.2, "language": "en",
        "silences": [[12.1, 14.6]],       # quiet stretches of 0.3 s or more, measured from the audio itself
        "quality": {"speech_ratio": 0.71, "noisy": false, "dropped_segments": 0},
    }

English: Whisper small (int8). Bangla: BanglaASR, a Whisper small fine-tune on Common Voice Bangla
(plain Whisper small wrote Telugu/Hindi script on our Bangla recordings and caught 0/20 tech terms;
BanglaASR caught 18/20), converted to CTranslate2 int8 by convert_bn.py so it runs about 4x faster
than the transformers pipeline.

Runs only inside the speech service (on Modal, see modal_app.py). The PrepNest backend on Render never imports
this file: it calls the service over HTTP (backend/app/services/speech.py).
"""
from __future__ import annotations

import os
import re
import subprocess
import threading

import numpy as np

SR = 16000
FRAME = 0.03  # seconds per energy frame

# A model size ("small", downloaded on first use) or a folder holding a converted model.
EN_MODEL = os.getenv("EN_MODEL", "small")
BN_MODEL_DIR = os.getenv("BN_MODEL_DIR", "/data/models/banglaasr-ct2")
CPU_THREADS = int(os.getenv("CPU_THREADS", "0"))  # 0 = all cores

# Filler-first prompt so "umm/uh" are kept, plus tech words
EN_FILLERS = "Umm, uh, so, like..."
EN_PROMPT = (EN_FILLERS + " React, API, FastAPI, Supabase, database, SQL, PostgreSQL, "
             "Redis, Python, OOP, Docker, LeetCode, base62, reads, writes, POST /shorten.")

# ---- per-question hint (the request's optional "prompt" field)
# The backend sends the question's keywords, e.g. "Topics: JWT, token, header." or, for Bangla,
# "আমি JWT, token, header নিয়ে কথা বলছি।". It goes to faster-whisper as `hotwords`, which is put in front of
# every 30 s window (initial_prompt only reaches the first window when condition_on_previous_text is off).
# Whisper then spells those words as written there. Without a prompt the decode is exactly as before.
# Prompt tokens come out of the 448 tokens a window may use, so the prompt is kept short, and Bangla pieces are
# made shorter by the same share so their text still fits (see _bn_piece_limits).
PROMPT_MAX_TOKENS = {"en": 120, "bn": 64}
# Bangla: off by default. Measured Dec 14 2026 on 16 synthetic mixed Bangla-English clips, BanglaASR (a fine-tune)
# did not switch to English letters with the hint; it cut off or looped on 5 clips and was up to 4x slower on
# some, and the keyword score fell on 4 clips and rose on 3 (average 23.6 -> 20.7). The backend still sends
# the Bangla hint, so it can be tried again with BN_USE_PROMPT=true (for example with another Bangla model).
BN_USE_PROMPT = os.getenv("BN_USE_PROMPT", "false").strip().lower() in ("1", "true", "yes", "on")

# ---- silence and noise handling
# Whisper "hears" these on silence or background noise. A transcript made only of them is dropped.
HALLUCINATIONS = {
    "thank you", "thank you very much", "thanks for watching", "thank you for watching", "you",
    "bye", "subscribe", "please subscribe", "subtitles by the amara org community",
    "ধন্যবাদ", "সাবস্ক্রাইব করুন",
}
NO_SPEECH_PROB = 0.6     # a segment Whisper itself thinks is not speech...
LOW_LOGPROB = -1.0       # ...and is unsure about, is dropped
MIN_SPEECH_RATIO = 0.03  # under 3% of frames above the noise floor = silence: the model is not run
MIN_SILENCE = 0.3        # report quiet stretches at least this long
# When a decode looks wrong (repeats itself, or the model is unsure), Whisper decodes the 30 s window again at a
# higher temperature. faster-whisper's default tries up to 6 temperatures, each a full beam search, which can make
# one clip several times slower (seen on Modal: 85 s for an 11.5 s Bangla clip). Two tries bound that cost.
TEMPERATURES = (0.0, 0.4)
# Bangla: BanglaASR writes Bangla almost letter by letter, about 12 tokens per word and 25-30 tokens per second
# of speech, while Whisper decodes at most 448 tokens per 30 s window. On a 53 s answer the default 30 s windows
# kept only 42 of about 110 words and looped on junk tokens up to that limit (slow: the likely cause of an 85 s
# run on an 11.5 s clip). So Bangla audio over 15 s is cut at natural pauses into pieces of about 12 s (never over
# 15 s, about 420 tokens): the same answer then came back complete. We tried 8 s pieces with a token cap too:
# words got cut mid-letter, so no cap. Greedy decoding (beam 1) caught as many tech terms as beam 5 on our
# clips and runs about twice as fast.
BN_CHUNK_TARGET = float(os.getenv("BN_CHUNK_TARGET", "12"))
BN_CHUNK_MAX = float(os.getenv("BN_CHUNK_MAX", "15"))
BN_BEAM = 1
# A piece may produce at most this many tokens per second of audio. Normal Bangla speech measured 25-30, so only a
# decoder stuck in a loop reaches it; it is then stopped early instead of running to 448 tokens (bn4: 41 s for
# 11.5 s, end of the answer lost), and that piece is decoded again as two halves.
BN_TOKENS_PER_SEC = float(os.getenv("BN_TOKENS_PER_SEC", "34"))

_en_model = None
_bn_model = None
_load_lock = threading.Lock()  # the warm-up thread and a first request must not load a model twice


def load_audio(path: str) -> np.ndarray:
    """Decode any format the browser records (webm/opus, ogg, mp4/m4a, wav, mp3) to 16 kHz mono float32."""
    out = subprocess.run(
        ["ffmpeg", "-nostdin", "-loglevel", "error", "-i", path, "-f", "s16le", "-ac", "1", "-ar", str(SR), "-"],
        capture_output=True, check=True, timeout=60,
    ).stdout
    return np.frombuffer(out, np.int16).astype(np.float32) / 32768.0


def _frame_rms(audio: np.ndarray) -> np.ndarray:
    n = int(FRAME * SR)
    k = audio.size // n
    return np.sqrt(np.mean(audio[: k * n].reshape(k, n) ** 2, axis=1) + 1e-12)


def speech_activity(audio: np.ndarray) -> dict:
    """Cheap energy check, used to skip silent clips and to flag noisy ones.

    speech_ratio: share of 30 ms frames clearly louder than the quietest part of the clip.
    noisy: the quiet part is itself loud (fan, traffic, a crowd), so there are no real gaps.
    """
    if audio.size < SR // 4 or float(np.max(np.abs(audio), initial=0.0)) < 0.01:
        return {"speech_ratio": 0.0, "noisy": False}  # under a quarter second, or a muted microphone
    rms = _frame_rms(audio)
    p10, p95 = float(np.percentile(rms, 10)), float(np.percentile(rms, 95))
    ratio = float((rms > max(p10 * 3, 0.004)).mean())
    return {"speech_ratio": round(ratio, 3), "noisy": bool(p10 > 0.02 and p10 > 0.2 * p95)}


def find_silences(audio: np.ndarray, min_len: float = MIN_SILENCE) -> list[list[float]]:
    """Quiet stretches measured from the audio, as [start, end] seconds.

    Word timestamps alone miss pauses: Whisper often stretches the word before a pause over the gap.
    The backend uses these to count pauses over 2 seconds.
    """
    if audio.size < SR // 4:
        return []
    rms = _frame_rms(audio)
    loud = float(np.percentile(rms, 95))
    threshold = max(float(np.percentile(rms, 10)) * 2.5, loud * 0.05, 0.003)
    quiet = rms < threshold
    out, start = [], None
    for i, q in enumerate(np.append(quiet, False)):
        if q and start is None:
            start = i
        elif not q and start is not None:
            if (i - start) * FRAME >= min_len:
                out.append([round(start * FRAME, 2), round(i * FRAME, 2)])
            start = None
    return out


def _norm(text: str) -> str:
    return re.sub(r"[^\w\sঀ-৿]", "", text.lower()).strip()


def _collapse_repeats(words: list[dict], max_run: int = 4) -> list[dict]:
    """Whisper loops on noise ("the the the the ..."): keep at most max_run copies of a repeated word."""
    out, run = [], 0
    for w in words:
        run = run + 1 if out and _norm(out[-1]["word"]) == _norm(w["word"]) else 1
        if run <= max_run:
            out.append(w)
    return out


_LOOPED = re.compile(r"(.{2,10})\1{3,}")  # "ক্সম্যোক্সম্যোক্সম্যো...": the decoder stuck in a loop


def clean_words(words: list[dict]) -> list[dict]:
    # zero-length words are decoder repeats, not speech (seen on Bangla clips around long pauses)
    words = [w for w in words if w["word"] and w["end"] > w["start"] and not _LOOPED.search(w["word"])]
    words = _collapse_repeats(words)
    if _norm(" ".join(w["word"] for w in words)) in HALLUCINATIONS:
        return []
    return words


def _prompt_tokens(model, text: str) -> list[int]:
    return model.hf_tokenizer.encode(" " + text.strip(), add_special_tokens=False).ids


def fit_prompt(model, prompt: str | None, language: str) -> tuple[str | None, int]:
    """The hint trimmed (whole words from the end) to PROMPT_MAX_TOKENS, and its token count. (None, 0) if empty."""
    words = (prompt or "").split()
    limit = PROMPT_MAX_TOKENS.get(language, 64)
    while words:
        text = " ".join(words)
        n = len(_prompt_tokens(model, text))
        if n <= limit:
            return text, n
        words.pop()
    return None, 0


def _bn_piece_limits(prompt_tokens: int) -> tuple[float, float]:
    """Bangla piece length. A prompt uses part of the 448-token window, so pieces shrink by the same share."""
    if not prompt_tokens:
        return BN_CHUNK_TARGET, BN_CHUNK_MAX
    share = max(0.5, (440 - prompt_tokens - 8) / 440)
    return BN_CHUNK_TARGET * share, BN_CHUNK_MAX * share


def transcribe(path: str, language: str = "en", prompt: str | None = None) -> dict:
    """Speech to text with word timestamps. language: "en" or "bn". prompt: optional spelling hint (see above)."""
    audio = load_audio(path)
    duration = round(len(audio) / SR, 2)
    activity = speech_activity(audio)
    result = {"text": "", "words": [], "duration": duration, "language": language, "silences": [],
              "quality": {**activity, "dropped_segments": 0}}
    if activity["speech_ratio"] < MIN_SPEECH_RATIO:
        return result
    silences = find_silences(audio)
    model = get_bn_model() if language == "bn" else get_en_model()
    if language == "bn" and not BN_USE_PROMPT:
        prompt = None
    hint, hint_tokens = fit_prompt(model, prompt, language) if prompt else (None, 0)
    if language == "bn":
        beam = BN_BEAM
        target, longest = _bn_piece_limits(hint_tokens)
        pieces = split_at_pauses(len(audio) / SR, silences, target, longest)
    else:
        beam = 5
        pieces = [(0.0, len(audio) / SR)]
    stats = {"dropped_segments": 0, "retried_segments": 0, "loops": 0, "resplit": 0}
    words = []
    for start, end in pieces:
        got, looped = _decode(model, audio, start, end, language, beam, stats, hint, hint_tokens)
        if looped and language == "bn" and end - start > 4:
            # The decoder got stuck (and was stopped by the token cap): decode the two halves on their own,
            # cut at the pause nearest the middle. A fresh start usually gets past the spot it looped on.
            stats["resplit"] += 1
            mid = _cut_near(silences, start, end)
            got = []
            for a, b in ((start, mid), (mid, end)):
                part, _ = _decode(model, audio, a, b, language, beam, stats, hint, hint_tokens)
                got += part
        words += got
    words = clean_words(words)
    result.update(text=" ".join(w["word"] for w in words), words=words, silences=silences if words else [])
    result["quality"].update(stats, pieces=len(pieces), prompt_tokens=hint_tokens)
    return result


def _decode(model, audio, start: float, end: float, language: str, beam: int, stats: dict,
            hint: str | None = None, hint_tokens: int = 0) -> tuple[list[dict], bool]:
    """Decode audio[start:end]. Returns its words (times in the full clip) and whether the decoder looped."""
    # the prompt (sot_prev + hint + 3 start tokens) and the new tokens must fit in Whisper's 448
    cap = min(440 - (hint_tokens + 6 if hint else 0), int(BN_TOKENS_PER_SEC * (end - start)) + 24) if language == "bn" else None
    if language == "en":
        initial = (EN_FILLERS if hint else EN_PROMPT)  # the hint replaces the fixed tech-word list
    else:
        initial = None
    segments, _info = model.transcribe(
        audio[int(start * SR): int(end * SR)],
        language=language,
        word_timestamps=True,
        vad_filter=False,  # keep silences so pauses can be measured
        initial_prompt=initial,
        hotwords=hint,
        condition_on_previous_text=False,  # one bad segment cannot repeat through the rest
        beam_size=beam,
        temperature=TEMPERATURES,
        max_new_tokens=cap,
    )
    words, tokens, looped = [], 0, False
    for s in segments:
        stats["retried_segments"] += s.temperature > 0  # this window needed the second try
        tokens = max(tokens, len(s.tokens))
        if s.no_speech_prob > NO_SPEECH_PROB and s.avg_logprob < LOW_LOGPROB:
            stats["dropped_segments"] += 1
            continue
        for w in s.words or []:
            looped |= bool(_LOOPED.search(w.word))
            words.append({"word": w.word.strip(), "start": round(float(w.start) + start, 2),
                          "end": round(float(w.end) + start, 2)})
    looped |= cap is not None and tokens >= cap - 2  # ran into the cap: real speech never needs that many
    stats["loops"] += looped
    return words, looped


def _cut_near(silences: list[list[float]], start: float, end: float) -> float:
    middle = (start + end) / 2
    mids = [(a + b) / 2 for a, b in silences if start + 2 <= (a + b) / 2 <= end - 2]
    return round(min(mids, key=lambda m: abs(m - middle)) if mids else middle, 2)


def split_at_pauses(duration: float, silences: list[list[float]], target: float, longest: float) -> list[tuple[float, float]]:
    """Cut [0, duration] into pieces of about `target` seconds, never over `longest`, cutting in the middle of a
    silence when there is one in range (so no word is cut in half)."""
    mids = [(a + b) / 2 for a, b in silences]
    cuts = [0.0]
    while duration - cuts[-1] > longest:
        lo, hi = cuts[-1] + target / 2, cuts[-1] + longest
        near = [m for m in mids if lo <= m <= hi]
        cuts.append(min(near, key=lambda m: abs(m - cuts[-1] - target)) if near else cuts[-1] + target)
    cuts.append(duration)
    return [(round(a, 2), round(b, 2)) for a, b in zip(cuts, cuts[1:])]


def get_en_model():
    global _en_model
    with _load_lock:
        if _en_model is None:
            from faster_whisper import WhisperModel

            _en_model = WhisperModel(EN_MODEL, device="cpu", compute_type="int8", cpu_threads=CPU_THREADS)
    return _en_model


def get_bn_model():
    global _bn_model
    with _load_lock:
        if _bn_model is None:
            from faster_whisper import WhisperModel

            _bn_model = WhisperModel(BN_MODEL_DIR, device="cpu", compute_type="int8", cpu_threads=CPU_THREADS)
    return _bn_model
