"""Real transcript and speech metrics on /session/{id}/answer. The speech service is faked with an
httpx.MockTransport, so the real HTTP client code runs without a network or any model."""
import httpx
import pytest
from fastapi.testclient import TestClient

from app import config
from app.main import app
from app.schemas import AnswerResponse
from app.services import speech, stt

client = TestClient(app)
AUDIO = ("answer.webm", b"\x1aE\xdf\xa3fake-audio", "audio/webm")
URL = "https://prepnest--prepnest-stt.modal.run"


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


def use_service(monkeypatch, handler):
    """Point the backend at a fake speech service. handler(request) -> httpx.Response."""
    monkeypatch.setattr(config, "STT_ENABLED", True)
    monkeypatch.setattr(config, "STT_URL", URL)
    monkeypatch.setattr(stt, "_client", httpx.AsyncClient(transport=httpx.MockTransport(handler)))


def returns(result, status=200):
    return lambda request: httpx.Response(status, json=result)


def test_metrics_from_word_gaps():
    text, m = speech.metrics_from(FAKE_RESULT, "en")
    assert text.startswith("Um I would")
    assert m.word_count == 10 and m.duration_sec == 6.2
    assert m.wpm == 100.0  # 10 words over 6.0 seconds of speech
    assert m.filler_count == 1 and m.fillers == {"um": 1}
    assert m.pause_count == 1 and m.longest_pause_sec == 2.7
    assert m.pauses[0].start == 1.3 and m.pauses[0].end == 4.0


def test_measured_silences_win_over_word_gaps():
    # Whisper stretched "a" over the pause (ends at 3.9), but the audio was silent from 1.3 to 3.9.
    words = [dict(w) for w in FAKE_RESULT["words"]]
    words[4]["end"] = 3.9
    result = {**FAKE_RESULT, "words": words, "silences": [[0.0, 0.2], [1.3, 3.9], [6.0, 6.2]]}
    _, m = speech.metrics_from(result, "en")
    assert m.pause_count == 1 and m.pauses[0].start == 1.3 and m.pauses[0].end == 3.9
    # trailing silence after the last word is not a pause
    _, m = speech.metrics_from({**result, "silences": [[6.0, 9.0]]}, "en")
    assert m.pause_count == 0


def test_bangla_fillers_are_counted():
    result = {"text": "মানে process হলো আসলে একটা program", "words": [
        _w("মানে", 0, 0.4), _w("process", 0.5, 1.0), _w("হলো", 1.0, 1.3), _w("আসলে", 1.4, 1.8),
        _w("একটা", 1.9, 2.2), _w("program", 2.2, 3.2)], "duration": 3.5, "language": "bn", "silences": []}
    _, m = speech.metrics_from(result, "bn")
    assert m.fillers == {"মানে": 1, "আসলে": 1} and m.wpm == pytest.approx(112.5)


def test_answer_returns_the_real_transcript(monkeypatch):
    seen = {}

    def handler(request: httpx.Request):
        seen["url"] = str(request.url)
        seen["body"] = request.read()
        return httpx.Response(200, json=FAKE_RESULT)

    use_service(monkeypatch, handler)
    r = client.post("/session/x/answer", files={"audio": AUDIO}, data={"language": "bn"})
    a = AnswerResponse(**r.json())
    assert a.transcript == FAKE_RESULT["text"]
    assert a.speech_metrics.word_count == 10 and a.speech_metrics.filler_count == 1
    assert seen["url"] == f"{URL}/transcribe"
    assert b'name="language"' in seen["body"] and b"bn" in seen["body"] and b"fake-audio" in seen["body"]


def test_token_is_sent_when_set(monkeypatch):
    monkeypatch.setattr(config, "STT_TOKEN", "s3cret")
    seen = {}

    def handler(request):
        seen["auth"] = request.headers.get("authorization")
        return httpx.Response(200, json=FAKE_RESULT)

    monkeypatch.setattr(config, "STT_ENABLED", True)
    monkeypatch.setattr(config, "STT_URL", URL)
    monkeypatch.setattr(stt, "_client", None)
    real = httpx.AsyncClient
    monkeypatch.setattr(stt.httpx, "AsyncClient", lambda **kw: real(transport=httpx.MockTransport(handler), **kw))
    client.post("/session/x/answer", files={"audio": AUDIO})
    assert seen["auth"] == "Bearer s3cret"


def test_silent_clip_scores_zero(monkeypatch):
    use_service(monkeypatch, returns({"text": "", "words": [], "duration": 3.0, "language": "en", "silences": []}))
    a = AnswerResponse(**client.post("/session/x/answer", files={"audio": AUDIO}).json())
    assert a.transcript == "" and a.speech_metrics.word_count == 0 and a.score.overall == 0


def test_stub_transcript_when_stt_url_is_empty():
    assert "stub transcript" in client.post("/session/x/answer", files={"audio": AUDIO}).json()["transcript"]


@pytest.mark.parametrize("handler", [
    returns({"detail": "boom"}, 500),
    returns({"detail": "busy"}, 503),
    lambda request: (_ for _ in ()).throw(httpx.ConnectError("asleep")),
    lambda request: (_ for _ in ()).throw(httpx.ReadTimeout("slow")),
])
def test_falls_back_to_the_stub_transcript_when_the_service_fails(monkeypatch, handler):
    use_service(monkeypatch, handler)
    r = client.post("/session/x/answer", files={"audio": AUDIO})
    assert r.status_code == 200 and "stub transcript" in r.json()["transcript"]


def test_kill_switch_skips_the_service(monkeypatch):
    use_service(monkeypatch, lambda request: pytest.fail("must not be called"))
    monkeypatch.setattr(config, "STT_ENABLED", False)
    assert "stub transcript" in client.post("/session/x/answer", files={"audio": AUDIO}).json()["transcript"]


def test_grammar_score_is_added_to_english_answers(monkeypatch):
    from app.services import grammar

    use_service(monkeypatch, returns(FAKE_RESULT))
    monkeypatch.setattr(config, "LANGUAGETOOL_URL", "https://api.languagetool.org/v2/check")
    lt = {"matches": [{"offset": 0, "length": 1, "message": "Agreement.", "replacements": [{"value": "We"}],
                       "rule": {"category": {"id": "GRAMMAR"}}}]}
    monkeypatch.setattr(grammar, "_client", httpx.AsyncClient(transport=httpx.MockTransport(lambda r: httpx.Response(200, json=lt))))
    m = AnswerResponse(**client.post("/session/x/answer", files={"audio": AUDIO}).json()).speech_metrics
    assert m.grammar_errors_per_100_words == 11.1 and m.grammar_score == 33 and m.grammar_tip.startswith('Say "We"')


def test_long_requests_follow_modals_303_redirect(monkeypatch):
    # Modal answers a web request that runs past 150 s with a 303 to a result URL that blocks until done.
    def handler(request):
        if "result=" not in str(request.url):
            return httpx.Response(303, headers={"location": f"{URL}/transcribe?result=fc-1"})
        return httpx.Response(200, json=FAKE_RESULT)

    monkeypatch.setattr(config, "STT_ENABLED", True)
    monkeypatch.setattr(config, "STT_URL", URL)
    monkeypatch.setattr(stt, "_client", None)
    real = httpx.AsyncClient
    monkeypatch.setattr(stt.httpx, "AsyncClient", lambda **kw: real(transport=httpx.MockTransport(handler), **kw))
    a = AnswerResponse(**client.post("/session/x/answer", files={"audio": AUDIO}).json())
    assert a.transcript == FAKE_RESULT["text"]
