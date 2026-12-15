"""PrepNest speech service: speech-to-text and the interviewer voice. Deployed on Modal (modal_app.py), CPU only.

    GET  /health                      -> {"ok": true, "models": {...}}
    POST /transcribe  (multipart: audio, language=en|bn, optional prompt = a spelling hint for Whisper, such as
                       "Topics: JWT, token, header." built by the backend from the question's keywords)
                                      -> {"text", "words": [{"word","start","end"}], "duration", "language", "quality", "seconds"}
    GET  /tts?text=...&lang=en|bn     -> audio/mpeg, cached on disk per (voice, rate, text)

The PrepNest backend (Render) calls /transcribe with STT_URL. The browser plays /tts URLs directly
(the backend puts them in audio_url / next_audio_url). Heavy packages live only here.

Optional: set STT_TOKEN in the Modal secret "prepnest-stt" and the same STT_TOKEN on Render; /transcribe then needs
the header "Authorization: Bearer <STT_TOKEN>". /tts stays open so an <audio> tag can play it.
"""
from __future__ import annotations

import asyncio
import hashlib
import os
import tempfile
import threading
import time
from contextlib import asynccontextmanager

from fastapi import FastAPI, File, Form, Header, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

import stt
import tts

MAX_AUDIO_BYTES = 10 * 1024 * 1024
MAX_TTS_CHARS = 600
MAX_PROMPT_CHARS = 400  # stt.py also caps it in tokens; this only bounds what is read from the request
TOKEN = os.getenv("STT_TOKEN", "").strip()
CACHE_DIR = os.getenv("TTS_CACHE_DIR", "/tmp/tts-cache")  # a Modal Volume in production, so the cache survives restarts
os.makedirs(CACHE_DIR, exist_ok=True)

@asynccontextmanager
async def lifespan(_app: FastAPI):
    threading.Thread(target=_warm, daemon=True).start()  # load both models without blocking /health
    yield


app = FastAPI(title="PrepNest speech service", version="1.0.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["GET", "POST"], allow_headers=["*"])

# One transcription at a time per container: two runs in parallel on the same cores are slower than two in a row.
_stt_lock = threading.Lock()
_loaded = {"en": False, "bn": False}


def log(*parts) -> None:
    print("[speech]", *parts, flush=True)


def _warm() -> None:
    for lang, load in (("en", stt.get_en_model), ("bn", stt.get_bn_model)):
        started = time.time()
        try:
            load()
            _loaded[lang] = True
            log(f"{lang} model ready in {time.time() - started:.0f}s")
        except Exception as e:  # noqa: BLE001
            log(f"{lang} model failed to load: {type(e).__name__}: {e}")


@app.get("/")
@app.get("/health")
async def health():
    return {"ok": True, "service": "prepnest-speech", "models": _loaded}


def _run(path: str, language: str, prompt: str) -> dict:
    with _stt_lock:
        # without a prompt the call is exactly the one older backends made
        return stt.transcribe(path, language, prompt=prompt) if prompt else stt.transcribe(path, language)


@app.post("/transcribe")
async def transcribe(
    audio: UploadFile = File(...),
    language: str = Form("en"),
    prompt: str = Form(""),
    authorization: str | None = Header(None),
):
    if TOKEN and authorization != f"Bearer {TOKEN}":
        raise HTTPException(401, "Missing or wrong token.")
    if language not in ("en", "bn"):
        raise HTTPException(422, "language must be en or bn.")
    data = await audio.read()
    if not data:
        raise HTTPException(400, "The audio clip is empty.")
    if len(data) > MAX_AUDIO_BYTES:
        raise HTTPException(413, "The audio clip is larger than 10 MB.")
    suffix = os.path.splitext(audio.filename or "")[1] or ".webm"
    fd, path = tempfile.mkstemp(suffix=suffix)
    started = time.time()
    try:
        with os.fdopen(fd, "wb") as f:
            f.write(data)
        try:
            result = await asyncio.to_thread(_run, path, language, prompt.strip()[:MAX_PROMPT_CHARS])
        except Exception as e:  # unreadable or corrupt audio
            log(f"cannot decode {len(data)}B {suffix}: {type(e).__name__}: {e}")
            raise HTTPException(415, "Could not read this audio clip.") from e
    finally:
        try:
            os.unlink(path)
        except OSError:
            pass
    result["seconds"] = round(time.time() - started, 2)
    log(f"{language} {result['duration']}s -> {len(result['words'])} words in {result['seconds']}s "
        f"prompt={'yes' if prompt.strip() else 'no'} "
        f"quality={result['quality']} \"{result['text'][:80]}\"")
    return result


@app.get("/tts")
async def speak(
    text: str = Query(..., min_length=1, max_length=MAX_TTS_CHARS),
    lang: str = Query("en", pattern="^(en|bn)$"),
):
    voice = tts.VOICES[lang]
    key = hashlib.sha1(f"{voice}|{tts.DEFAULT_RATE}|{text.strip()}".encode()).hexdigest()
    path = os.path.join(CACHE_DIR, f"{key}.mp3")
    if not os.path.exists(path):
        try:
            data = await tts.speak(text.strip(), lang)
        except Exception as e:  # Edge TTS unreachable: the browser falls back to speechSynthesis
            log(f"tts failed: {type(e).__name__}: {e}")
            raise HTTPException(503, "Text to speech is not available right now.") from e
        tmp = path + ".part"
        with open(tmp, "wb") as f:
            f.write(data)
        os.replace(tmp, path)
        log(f"tts {lang} {len(text)} chars -> {len(data)}B (new)")
    return FileResponse(path, media_type="audio/mpeg", headers={"Cache-Control": "public, max-age=31536000, immutable"})
