"""Interviewer voice: an audio URL per question, served and cached by the speech service.

The speech service (speech-service/, on Modal) speaks a question with Microsoft Edge neural voices
(en-US-GuyNeural, bn-BD-NabanitaNeural) on first request and keeps the MP3 on disk, so a repeated question
costs nothing. The browser plays the URL directly; Render only builds the link.

    audio_url(question, Language.bn)
    -> "https://<workspace>--prepnest-stt.modal.run/tts?lang=bn&text=REST%20API%20..."

None (STT_URL empty, TTS_ENABLED=false, or a very long question) means: use the browser's speechSynthesis.
The frontend should also fall back to speechSynthesis if the audio fails to load or play.
"""
from __future__ import annotations

import asyncio
from typing import Optional
from urllib.parse import urlencode

import httpx

from .. import config
from ..logging_setup import get_logger
from ..schemas import Language, Question

log = get_logger("tts")
CODE_NOTE = {Language.en: "The code is on your screen.", Language.bn: "কোডটি আপনার স্ক্রিনে আছে।"}
MAX_CHARS = 600  # same limit as the speech service


def audio_url(question: Optional[Question], language: Language) -> Optional[str]:
    if question is None or not (config.TTS_ENABLED and config.STT_URL):
        return None
    text = question.text.strip()
    if "\n" in text:  # code reading: the code is on the screen, the voice only reads the first line
        text = f"{text.splitlines()[0].strip()} {CODE_NOTE.get(language, CODE_NOTE[Language.en])}"
    if not text or len(text) > MAX_CHARS:
        return None
    return f"{config.STT_URL}/tts?{urlencode({'lang': language.value, 'text': text})}"


async def _fetch_all(urls: list[str]) -> None:
    ok = 0
    async with httpx.AsyncClient(timeout=httpx.Timeout(90, connect=10)) as client:
        for url in urls:  # one at a time: the speech service is also transcribing
            try:
                r = await client.get(url)
                ok += r.status_code == 200
            except httpx.HTTPError:
                pass
    log.info("interviewer voice cached for %d/%d questions", ok, len(urls))


def prefetch(questions: list[Question], language: Language) -> None:
    """Generate every question's audio in the background at session start, so each plays instantly.
    It also starts a scaled-to-zero speech service before the first answer is uploaded."""
    urls = [u for u in (audio_url(q, language) for q in questions) if u]
    if not urls:
        return
    try:
        asyncio.get_running_loop().create_task(_fetch_all(urls))
    except RuntimeError:
        pass
