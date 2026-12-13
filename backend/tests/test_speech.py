"""Real transcript and speech metrics on /session/{id}/answer (Whisper replaced by a fake, so no model is needed)."""
from fastapi.testclient import TestClient

from app import config
from app.main import app
from app.schemas import AnswerResponse
from app.services import speech

client = TestClient(app)
AUDIO = ("answer.webm", b"\x1aE\xdf\xa3fake-audio", "audio/webm")


def _w(word, start, end):
    return {"word": word, "start": start, "end": end}


FAKE_RESULT = {
    "text": "Um I would use a list when the items change",
    "words": [_w("Um", 0.0, 0.4), _w("I", 0.5, 0.6), _w("would", 0.6, 0.9), _w("use", 0.9, 1.2), _w("a", 1.2, 1.3),
              _w("list", 4.0, 4.4),  # a 2.7 second pause before this word
              _w("when", 4.5, 4.8), _w("the", 4.8, 4.9), _w("items", 4.9, 5.3), _w("change", 5.3, 6.0)],
    "duration": 6.2,
    "language": "en",
}


class FakeStt:
    @staticmethod
    def transcribe(path, language="en"):
        return FAKE_RESULT


def test_metrics_from_whisper_output():
    text, m = speech.metrics_from(FAKE_RESULT, "en")
    assert text.startswith("Um I would")
    assert m.word_count == 10 and m.duration_sec == 6.2
    assert m.wpm == 100.0  # 10 words over 6.0 seconds of speech
    assert m.filler_count == 1 and m.fillers == {"um": 1}
    assert m.pause_count == 1 and m.longest_pause_sec == 2.7
    assert m.pauses[0].start == 1.3 and m.pauses[0].end == 4.0


def test_answer_returns_the_real_transcript_when_stt_is_on(monkeypatch):
    monkeypatch.setattr(config, "STT_ENABLED", True)
    monkeypatch.setattr(speech, "_load", lambda: FakeStt)
    r = client.post("/session/x/answer", files={"audio": AUDIO})
    a = AnswerResponse(**r.json())
    assert a.transcript == FAKE_RESULT["text"]
    assert a.speech_metrics.word_count == 10 and a.speech_metrics.filler_count == 1


def test_silent_clip_scores_zero(monkeypatch):
    class Silent:
        @staticmethod
        def transcribe(path, language="en"):
            return {"text": "", "words": [], "duration": 3.0, "language": "en"}

    monkeypatch.setattr(config, "STT_ENABLED", True)
    monkeypatch.setattr(speech, "_load", lambda: Silent)
    a = AnswerResponse(**client.post("/session/x/answer", files={"audio": AUDIO}).json())
    assert a.transcript == "" and a.speech_metrics.word_count == 0 and a.score.overall == 0


def test_falls_back_to_the_stub_transcript_when_stt_is_unavailable_or_fails(monkeypatch):
    monkeypatch.setattr(config, "STT_ENABLED", True)
    monkeypatch.setattr(speech, "_load", lambda: None)  # not installed
    assert "stub transcript" in client.post("/session/x/answer", files={"audio": AUDIO}).json()["transcript"]

    class Broken:
        @staticmethod
        def transcribe(path, language="en"):
            raise RuntimeError("cannot decode audio")

    monkeypatch.setattr(speech, "_load", lambda: Broken)  # ffmpeg missing, bad clip...
    r = client.post("/session/x/answer", files={"audio": AUDIO})
    assert r.status_code == 200 and "stub transcript" in r.json()["transcript"]
