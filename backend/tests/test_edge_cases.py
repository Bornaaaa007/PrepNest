"""Day 5 edge cases on /session/{id}/answer: silence, noise, very short answers, a blocked microphone,
an unreadable clip and a sleeping speech service. The speech service is faked with httpx.MockTransport."""
import httpx
import pytest
from fastapi.testclient import TestClient

from app import config
from app.main import app
from app.schemas import AnswerResponse
from app.services import delivery, stt

client = TestClient(app)
AUDIO = ("answer.webm", b"\x1aE\xdf\xa3fake-audio", "audio/webm")
START = {"user_id": "u1", "role": "Developer", "level": "junior"}


def service(monkeypatch, handler):
    monkeypatch.setattr(config, "STT_ENABLED", True)
    monkeypatch.setattr(config, "STT_URL", "https://prepnest--prepnest-stt.modal.run")
    monkeypatch.setattr(stt, "_client", httpx.AsyncClient(transport=httpx.MockTransport(handler)))


def heard(words, duration, **quality):
    result = {"text": " ".join(w for w, _, _ in words), "duration": duration, "language": "en", "silences": [],
              "words": [{"word": w, "start": s, "end": e} for w, s, e in words],
              "quality": {"speech_ratio": 0.5, "noisy": False, "dropped_segments": 0, **quality}}
    return lambda request: httpx.Response(200, json=result)


def answer(lang="en", **files):
    sid = client.post("/session/start", json={**START, "language": lang}).json()["session_id"]
    r = client.post(f"/session/{sid}/answer", files={"audio": AUDIO}, data={"language": lang})
    assert r.status_code == 200
    return AnswerResponse(**r.json())


def test_silence_gets_zero_and_a_microphone_tip(monkeypatch):
    service(monkeypatch, heard([], 6.0, speech_ratio=0.0))
    a = answer()
    assert a.transcript == "" and a.score.overall == 0 and a.delivery_score is None
    assert a.delivery_feedback == delivery.TEXT["en"]["silent"]


def test_blocked_microphone_header_only_clip_is_treated_as_silence(monkeypatch):
    # A blocked or muted mic still produces a tiny webm with no sound in it.
    service(monkeypatch, heard([], 0.0, speech_ratio=0.0))
    a = answer("bn")
    assert a.delivery_score is None and a.delivery_feedback == delivery.TEXT["bn"]["silent"]


def test_skipped_answer_moves_on_without_audio():
    sid = client.post("/session/start", json=START).json()["session_id"]
    a = AnswerResponse(**client.post(f"/session/{sid}/answer", data={"skipped": "true"}).json())
    assert a.speech_metrics.word_count == 0 and a.delivery_score is None and a.next_question is not None


def test_unreadable_clip(monkeypatch):
    service(monkeypatch, lambda request: httpx.Response(415, json={"detail": "Could not read this audio clip."}))
    a = answer()
    assert a.transcript == "" and a.delivery_score is None
    assert a.delivery_feedback == delivery.TEXT["en"]["unreadable"]


def test_noisy_room_is_mentioned(monkeypatch):
    words = [(w, i * 0.4, i * 0.4 + 0.35) for i, w in enumerate(("I would use a list when the items change and a "
                                                                  "tuple when the data is fixed for example a pair "
                                                                  "of coordinates on a map").split())]
    service(monkeypatch, heard(words, 11.0, noisy=True))
    a = answer()
    assert a.delivery_feedback.endswith(delivery.TEXT["en"]["noisy"])


def test_only_background_noise(monkeypatch):
    service(monkeypatch, heard([], 5.0, speech_ratio=0.0, noisy=True))
    a = answer("bn")
    assert a.delivery_score is None and a.delivery_feedback == delivery.TEXT["bn"]["noise_only"]


def test_one_word_answer(monkeypatch):
    service(monkeypatch, heard([("Yes", 0.5, 0.9)], 2.0))
    a = answer()
    assert a.speech_metrics.word_count == 1 and a.speech_metrics.wpm is None
    assert a.delivery_score <= delivery.SHORT_CAP and a.delivery_feedback.startswith("Your answer was very short")


@pytest.mark.parametrize("error", [httpx.ConnectError("asleep"), httpx.ReadTimeout("waking up")])
def test_sleeping_service_never_breaks_the_interview(monkeypatch, error):
    def handler(request):
        raise error

    service(monkeypatch, handler)
    a = answer()
    assert "stub transcript" in a.transcript and a.next_question is not None


@pytest.mark.parametrize("handler", [
    lambda request: httpx.Response(200, text="<html>not json</html>"),  # proxy error page
    lambda request: httpx.Response(200, json={"words": [{"word": "hi"}]}),  # words without timestamps
])
def test_broken_service_reply_never_breaks_the_interview(monkeypatch, handler):
    service(monkeypatch, handler)
    a = answer()
    assert "stub transcript" in a.transcript and a.next_question is not None
