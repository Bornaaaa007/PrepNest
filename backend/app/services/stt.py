"""Speech-to-text client: sends one answer clip to the speech service (STT_URL) and returns its JSON.

The models (faster-whisper for English, BanglaASR for Bangla) run in speech-service/ on Modal, so this
file only needs httpx. Nothing heavy is installed on Render or on a teammate's laptop.

    result = await transcribe(audio_bytes, "answer.webm", "bn")
    # {"text", "words": [{"word","start","end"}], "duration", "language", "silences", "quality"} or None

None means "use the stub transcript": STT_URL is empty, the service is down, or it timed out.
Modal answers a request that runs past 150 s with a 303 redirect to a result URL, so redirects are followed.
"""
from __future__ import annotations

import asyncio
import time
from typing import Optional

import httpx

from .. import config
from ..logging_setup import get_logger

log = get_logger("stt")

MIME = {".webm": "audio/webm", ".ogg": "audio/ogg", ".wav": "audio/wav", ".mp3": "audio/mpeg",
        ".m4a": "audio/mp4", ".mp4": "audio/mp4"}

_client: Optional[httpx.AsyncClient] = None


def enabled() -> bool:
    return bool(config.STT_ENABLED and config.STT_URL)


def _http() -> httpx.AsyncClient:
    global _client
    if _client is None:
        headers = {"Authorization": f"Bearer {config.STT_TOKEN}"} if config.STT_TOKEN else {}
        _client = httpx.AsyncClient(headers=headers, follow_redirects=True,
                                    timeout=httpx.Timeout(config.STT_TIMEOUT_SEC, connect=10))
    return _client


async def transcribe(data: bytes, filename: str, language: str, prompt: Optional[str] = None) -> Optional[dict]:
    """prompt: optional hint for Whisper (stt_hints.hint_prompt). A speech service older than this field
    ignores it, so the backend and the service can be deployed in either order."""
    if not enabled():
        return None
    form = {"language": language}
    if prompt:
        form["prompt"] = prompt
    ext = "." + filename.rsplit(".", 1)[-1].lower() if "." in filename else ".webm"
    started = time.time()
    try:
        r = await _http().post(
            f"{config.STT_URL}/transcribe",
            files={"audio": (f"answer{ext}", data, MIME.get(ext, "application/octet-stream"))},
            data=form,
        )
    except httpx.HTTPError as e:
        log.warning("speech service unreachable after %.1fs (%s): stub transcript", time.time() - started, type(e).__name__)
        return None
    if r.status_code == 415:  # the clip could not be decoded: treat as no speech, not as a service failure
        log.warning("speech service could not read the clip (%dB %s)", len(data), ext)
        return {"text": "", "words": [], "duration": 0.0, "language": language, "silences": [],
                "quality": {"unreadable": True}}
    if r.status_code != 200:
        log.warning("speech service HTTP %s: %s", r.status_code, r.text[:200])
        return None
    out = r.json()
    log.info("%s %.1fs audio -> %d words in %.1fs (service %.1fs)", language, out.get("duration") or 0,
             len(out.get("words") or []), time.time() - started, out.get("seconds") or 0)
    return out


async def wake() -> None:
    """Ping /health so a scaled-to-zero service starts loading its models before the first answer arrives."""
    if not enabled():
        return
    try:
        r = await _http().get(f"{config.STT_URL}/health", timeout=httpx.Timeout(90, connect=10))
        log.info("speech service awake: %s", r.text[:120])
    except httpx.HTTPError as e:
        log.warning("speech service did not answer /health: %s", type(e).__name__)


def wake_in_background() -> None:
    if enabled():
        try:
            asyncio.get_running_loop().create_task(wake())
        except RuntimeError:
            pass
