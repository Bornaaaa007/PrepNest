"""Text to speech for the interviewer voice (Microsoft Edge neural voices via edge-tts).

edge-tts needs no API key or model download, only internet access to
speech.platform.bing.com. It lives in requirements-ml.txt, not requirements.txt,
so the Render deploy is unaffected; the import happens on first use.

    audio = await speak("How do you manage state in React?", "en")
    audio = await speak("আপনি React এ state কিভাবে manage করেন?", "bn")

Both return MP3 bytes (24 kHz mono, 48 kbit/s).
"""
import os
import re

VOICES = {
    "en": "en-US-GuyNeural",       # alternative: en-US-JennyNeural
    "bn": "bn-BD-NabanitaNeural",  # alternative: bn-BD-PradeepNeural
}
# Slightly slower than default so candidates can follow a question.
DEFAULT_RATE = "-5%"

# A run of Latin-script text (English tech terms inside a Bangla sentence),
# e.g. "React", "REST API", "GET, POST".
_LATIN_RUN = re.compile(r"[A-Za-z][A-Za-z0-9+#./()'\- ,]*[A-Za-z0-9+#)]|[A-Za-z]")


async def _synth(text: str, voice: str, rate: str) -> bytes:
    import edge_tts

    chunks = []
    async for msg in edge_tts.Communicate(text, voice, rate=rate,
                                               proxy=os.getenv("HTTPS_PROXY") or None).stream():
        if msg["type"] == "audio":
            chunks.append(msg["data"])
    if not chunks:
        raise RuntimeError(f"TTS returned no audio for voice {voice}")
    return b"".join(chunks)


async def speak(text: str, lang: str = "en", voice: str | None = None,
                rate: str = DEFAULT_RATE, stitch: bool = False) -> bytes:
    """Speak one interview question. lang: "en" or "bn". Returns MP3 bytes.

    stitch=True (Bangla only): speak the Bangla parts with the Bangla voice and the
    English tech terms with the English voice, then join the clips. Off by default:
    the Bangla voice reads most English terms understandably, while stitched clips
    have about 0.7 s of silence at each join (a 6 s question became 16 s). Trimming
    that silence would need ffmpeg or pydub.
    """
    if lang not in VOICES:
        raise ValueError(f"Unsupported language {lang!r}; use 'en' or 'bn'")
    voice = voice or VOICES[lang]
    if lang != "bn" or not stitch:
        return await _synth(text, voice, rate)

    parts, pos = [], 0
    for m in _LATIN_RUN.finditer(text):
        if text[pos:m.start()].strip(" ,"):
            parts.append((text[pos:m.start()], voice))
        parts.append((m.group(), VOICES["en"]))
        pos = m.end()
    if text[pos:].strip(" ,?।"):
        parts.append((text[pos:], voice))
    # Every Edge voice returns the same MP3 format, so the frames can be joined.
    return b"".join([await _synth(t, v, rate) for t, v in parts])
