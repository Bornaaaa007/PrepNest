"""Interviewer voice URLs on /session/start and /answer (the speech service is never called in tests)."""
from urllib.parse import parse_qs, urlparse

from fastapi.testclient import TestClient

from app import config
from app.main import app
from app.services import tts

client = TestClient(app)
URL = "https://prepnest--prepnest-stt.modal.run"
START = {"user_id": "u1", "role": "Developer", "level": "junior", "language": "bn"}


def test_no_audio_url_without_the_speech_service():
    r = client.post("/session/start", json=START).json()
    assert r["audio_url"] is None


def test_audio_urls_point_at_the_cached_tts(monkeypatch):
    fetched = []

    async def fake_fetch(urls):
        fetched.extend(urls)

    monkeypatch.setattr(config, "STT_URL", URL)
    monkeypatch.setattr(tts, "_fetch_all", fake_fetch)
    r = client.post("/session/start", json=START).json()
    u = urlparse(r["audio_url"])
    assert f"{u.scheme}://{u.netloc}{u.path}" == f"{URL}/tts"
    assert parse_qs(u.query) == {"lang": ["bn"], "text": [r["question"]["text"]]}
    assert len(fetched) == r["total_questions"]  # every question is generated in the background

    a = client.post(f"/session/{r['session_id']}/answer", data={"skipped": "true"}).json()
    assert parse_qs(urlparse(a["next_audio_url"]).query)["text"] == [a["next_question"]["text"]]


def test_tts_can_be_switched_off(monkeypatch):
    monkeypatch.setattr(config, "STT_URL", URL)
    monkeypatch.setattr(config, "TTS_ENABLED", False)
    assert client.post("/session/start", json=START).json()["audio_url"] is None


def test_last_answer_has_no_next_audio(monkeypatch):
    monkeypatch.setattr(config, "STT_URL", URL)

    async def nothing(urls):
        return None

    monkeypatch.setattr(tts, "_fetch_all", nothing)
    r = client.post("/session/start", json=START).json()
    for _ in range(r["total_questions"]):
        a = client.post(f"/session/{r['session_id']}/answer", data={"skipped": "true"}).json()
    assert a["done"] is True and a["next_audio_url"] is None
