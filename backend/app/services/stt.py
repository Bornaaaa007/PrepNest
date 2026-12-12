import librosa
from faster_whisper import WhisperModel

# Loaded once when the server starts
model = WhisperModel("small", device="cpu", compute_type="int8")

# Filler-first prompt so "umm/uh" are kept, plus tech words
EN_PROMPT = ("Umm, uh, so, like... React, API, FastAPI, Supabase, database, SQL, PostgreSQL, "
             "Redis, Python, OOP, Docker, LeetCode, base62, reads, writes, POST /shorten.")

def transcribe(path: str) -> dict:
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
