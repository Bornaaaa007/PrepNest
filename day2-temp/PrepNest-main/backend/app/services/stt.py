import librosa
from faster_whisper import WhisperModel

# Loaded once when the server starts
model = WhisperModel("small", device="cpu", compute_type="int8")

# Filler-first prompt so "umm/uh" are kept, plus tech words
EN_PROMPT = ("Umm, uh, so, like... React, API, FastAPI, Supabase, database, SQL, PostgreSQL, "
             "Redis, Python, OOP, Docker, LeetCode, base62, reads, writes, POST /shorten.")

# Bangla: Whisper small fine-tuned on Common Voice Bangla. Plain Whisper small
# with language="bn" wrote Telugu/Hindi script on our recordings (0/20 tech terms);
# this model caught 15/20. Loaded on first Bangla request, needs torch + transformers
# (requirements-ml.txt).
BN_MODEL_ID = "bangla-speech-processing/BanglaASR"
# The fine-tune keeps Whisper small's architecture but its config lacks the
# attention heads used for word timestamps, so borrow openai/whisper-small's.
WHISPER_SMALL_ALIGNMENT_HEADS = [[5, 3], [5, 9], [8, 0], [8, 4], [8, 7], [8, 8],
                                 [9, 0], [9, 7], [9, 9], [10, 5]]
_bn_pipe = None


def transcribe(path: str, language: str = "en") -> dict:
    """Speech to text with word timestamps. language: "en" or "bn"."""
    if language == "bn":
        return _transcribe_bn(path)
    audio, _ = librosa.load(path, sr=16000)
    segments, info = model.transcribe(
        audio,
        language="en",
        word_timestamps=True,
        vad_filter=False,  # keep silences so pauses can be measured
        initial_prompt=EN_PROMPT,
    )
    words = [
        {"word": w.word.strip(), "start": round(float(w.start), 2), "end": round(float(w.end), 2)}
        for s in segments for w in s.words
    ]
    return {
        "text": " ".join(x["word"] for x in words),
        "words": words,
        "duration": round(len(audio) / 16000, 2),
        "language": "en",
    }


def _get_bn_pipe():
    global _bn_pipe
    if _bn_pipe is None:
        import torch
        from transformers import WhisperForConditionalGeneration, WhisperProcessor, pipeline

        bn_model = WhisperForConditionalGeneration.from_pretrained(BN_MODEL_ID)
        bn_model.generation_config.alignment_heads = WHISPER_SMALL_ALIGNMENT_HEADS
        processor = WhisperProcessor.from_pretrained(BN_MODEL_ID)
        _bn_pipe = pipeline(
            "automatic-speech-recognition",
            model=bn_model,
            tokenizer=processor.tokenizer,
            feature_extractor=processor.feature_extractor,
            chunk_length_s=30,
            device=0 if torch.cuda.is_available() else -1,
        )
    return _bn_pipe


def _run_bn(pipe, audio, **kwargs) -> dict:
    # The pipeline consumes the input dict, so build a fresh one for every call.
    try:
        return pipe({"raw": audio, "sampling_rate": 16000},
                    generate_kwargs={"language": "bengali", "task": "transcribe"}, **kwargs)
    except (ValueError, KeyError, TypeError):
        return pipe({"raw": audio, "sampling_rate": 16000}, **kwargs)


def _spread(text: str, start: float, end: float) -> list[dict]:
    """Share a chunk's time span across its words, weighted by word length."""
    toks = text.split()
    total = sum(len(t) for t in toks) or 1
    out, t = [], start
    for tok in toks:
        step = (end - start) * len(tok) / total
        out.append({"word": tok, "start": round(t, 2), "end": round(t + step, 2)})
        t += step
    return out


def _transcribe_bn(path: str) -> dict:
    audio, _ = librosa.load(path, sr=16000)
    duration = round(len(audio) / 16000, 2)
    pipe = _get_bn_pipe()
    words = []
    try:
        out = _run_bn(pipe, audio, return_timestamps="word")
        for ch in out.get("chunks", []):
            w = ch["text"].strip()
            start, end = ch["timestamp"]
            if not w or start is None:
                continue
            end = duration if end is None else end
            words.append({"word": w, "start": round(float(start), 2), "end": round(float(end), 2)})
        text = out["text"].strip()
    except Exception:
        # Word alignment failed: fall back to segment timestamps, spread across words.
        out = _run_bn(pipe, audio, return_timestamps=True)
        for ch in out.get("chunks", []):
            start, end = ch["timestamp"]
            start = 0.0 if start is None else float(start)
            end = duration if end is None else float(end)
            words.extend(_spread(ch["text"], start, end))
        text = out["text"].strip()
    return {
        "text": text or " ".join(x["word"] for x in words),
        "words": words,
        "duration": duration,
        "language": "bn",
    }
