"""Fast tests for the speech service. No models are loaded: stt.transcribe and tts.speak are replaced."""
import os
import sys

import numpy as np
import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import server as service  # noqa: E402
import stt  # noqa: E402

SR = stt.SR


@pytest.fixture()
def client(monkeypatch, tmp_path):
    monkeypatch.setattr(service, "_warm", lambda: None)
    monkeypatch.setattr(service, "CACHE_DIR", str(tmp_path))
    monkeypatch.setattr(service, "TOKEN", "")
    with TestClient(service.app) as c:
        yield c


def _tone(seconds, amp=0.3, freq=220):
    t = np.arange(int(seconds * SR)) / SR
    return (amp * np.sin(2 * np.pi * freq * t)).astype(np.float32)


def test_silence_is_detected():
    assert stt.speech_activity(np.zeros(SR * 3, dtype=np.float32))["speech_ratio"] == 0.0
    assert stt.speech_activity(np.zeros(100, dtype=np.float32))["speech_ratio"] == 0.0


def test_speech_like_clip_is_active_and_not_noisy():
    rng = np.random.default_rng(0)
    quiet = rng.normal(0, 0.001, SR).astype(np.float32)
    clip = np.concatenate([quiet, _tone(1.0), quiet, _tone(1.5), quiet])
    a = stt.speech_activity(clip)
    assert 0.3 < a["speech_ratio"] < 0.7 and a["noisy"] is False


def test_constant_loud_noise_is_flagged():
    rng = np.random.default_rng(1)
    a = stt.speech_activity(rng.normal(0, 0.2, SR * 3).astype(np.float32))
    assert a["noisy"] is True


def test_hallucinations_and_loops_are_removed():
    w = lambda x, s: {"word": x, "start": s, "end": s + 0.2}  # noqa: E731
    assert stt.clean_words([w("Thank", 0), w("you.", 0.3)]) == []
    looped = stt.clean_words([w("the", i) for i in range(10)])
    assert len(looped) == 4
    kept = stt.clean_words([w("Thank", 0), w("you", 0.3), w("for", 0.6), w("asking", 0.9)])
    assert len(kept) == 4


def test_silences_are_found_between_speech():
    rng = np.random.default_rng(2)
    quiet = lambda s: rng.normal(0, 0.001, int(s * SR)).astype(np.float32)  # noqa: E731
    clip = np.concatenate([_tone(1.0), quiet(2.5), _tone(1.0), quiet(0.1), _tone(0.5)])
    sil = stt.find_silences(clip)
    assert len(sil) == 1 and abs(sil[0][0] - 1.0) < 0.1 and abs(sil[0][1] - 3.5) < 0.1


def test_split_at_pauses():
    assert stt.split_at_pauses(15.0, [], 12, 20) == [(0.0, 15.0)]  # short answers stay whole
    pieces = stt.split_at_pauses(53.0, [[11.0, 11.6], [14.0, 14.4], [25.2, 25.8], [40.0, 40.5]], 12, 20)
    assert pieces == [(0.0, 11.3), (11.3, 25.5), (25.5, 40.25), (40.25, 53.0)]
    no_pauses = stt.split_at_pauses(50.0, [], 12, 20)
    assert all(b - a <= 20 for a, b in no_pauses) and no_pauses[-1][1] == 50.0


def test_zero_length_words_are_dropped():
    words = [{"word": "a", "start": 0.0, "end": 0.3}, {"word": "b", "start": 0.3, "end": 0.3},
             {"word": "জ্ঞোন্সম্য্যোক্টসম্যোক্সম্যোক্সম্যোক্সম্যোক্সম্যোক্স", "start": 0.4, "end": 9.0},
             {"word": "প্রোগ্রামিং", "start": 9.0, "end": 9.5}]
    assert [w["word"] for w in stt.clean_words(words)] == ["a", "প্রোগ্রামিং"]


def test_silent_file_skips_the_model(monkeypatch, tmp_path):
    monkeypatch.setattr(stt, "load_audio", lambda p: np.zeros(SR * 2, dtype=np.float32))
    monkeypatch.setattr(stt, "get_en_model", lambda: pytest.fail("model must not run on silence"))
    r = stt.transcribe("x.wav", "en")
    assert r["words"] == [] and r["text"] == "" and r["duration"] == 2.0


def test_transcribe_endpoint(client, monkeypatch):
    fake = {"text": "hello", "words": [{"word": "hello", "start": 0.0, "end": 0.5}], "duration": 1.0,
            "language": "bn", "quality": {"speech_ratio": 0.5, "noisy": False, "dropped_segments": 0}}
    seen = {}

    def fake_transcribe(path, language):
        seen["lang"] = language
        seen["exists"] = os.path.exists(path)
        return dict(fake)

    monkeypatch.setattr(stt, "transcribe", fake_transcribe)
    r = client.post("/transcribe", files={"audio": ("a.webm", b"123", "audio/webm")}, data={"language": "bn"})
    assert r.status_code == 200 and r.json()["text"] == "hello" and "seconds" in r.json()
    assert seen == {"lang": "bn", "exists": True}


def test_transcribe_rejects_bad_input(client, monkeypatch):
    assert client.post("/transcribe", files={"audio": ("a.webm", b"", "audio/webm")}).status_code == 400
    assert client.post("/transcribe", files={"audio": ("a.webm", b"1", "audio/webm")},
                       data={"language": "fr"}).status_code == 422

    def broken(path, language):
        raise RuntimeError("cannot decode")

    monkeypatch.setattr(stt, "transcribe", broken)
    assert client.post("/transcribe", files={"audio": ("a.webm", b"1", "audio/webm")}).status_code == 415


def test_token_is_checked_when_set(client, monkeypatch):
    monkeypatch.setattr(service, "TOKEN", "s3cret")
    monkeypatch.setattr(stt, "transcribe", lambda p, l: {"text": "", "words": [], "duration": 0, "language": l, "quality": {}})
    files = {"audio": ("a.webm", b"1", "audio/webm")}
    assert client.post("/transcribe", files=files).status_code == 401
    assert client.post("/transcribe", files=files, headers={"Authorization": "Bearer s3cret"}).status_code == 200


def test_tts_is_cached_per_text(client, monkeypatch):
    calls = []

    async def fake_speak(text, lang):
        calls.append((text, lang))
        return b"ID3fake-mp3"

    monkeypatch.setattr(service.tts, "speak", fake_speak)
    for _ in range(3):
        r = client.get("/tts", params={"text": "What is a REST API?", "lang": "en"})
        assert r.status_code == 200 and r.content == b"ID3fake-mp3"
        assert r.headers["content-type"] == "audio/mpeg"
    client.get("/tts", params={"text": "REST API কী?", "lang": "bn"})
    assert calls == [("What is a REST API?", "en"), ("REST API কী?", "bn")]


def test_tts_failure_returns_503(client, monkeypatch):
    async def down(text, lang):
        raise OSError("no network")

    monkeypatch.setattr(service.tts, "speak", down)
    assert client.get("/tts", params={"text": "Hi", "lang": "en"}).status_code == 503
    assert client.get("/tts", params={"text": "Hi", "lang": "fr"}).status_code == 422


def test_precache_reads_the_question_bank():
    import precache_tts

    dev = precache_tts.questions(precache_tts.BANK, "Developer")
    every = precache_tts.questions(precache_tts.BANK, None)
    assert 50 < len(dev) < len(every) and len(set(every)) == len(every)


class _Seg:
    def __init__(self, words, tokens):
        from types import SimpleNamespace as NS
        self.words = [NS(word=w, start=s, end=e) for w, s, e in words]
        self.tokens = list(range(tokens))
        self.temperature, self.no_speech_prob, self.avg_logprob = 0.0, 0.0, -0.2


def test_a_looping_bangla_piece_is_decoded_again_in_halves(monkeypatch):
    rng = np.random.default_rng(3)
    quiet = rng.normal(0, 0.001, int(0.6 * SR)).astype(np.float32)
    audio = np.concatenate([_tone(5.0), quiet, _tone(5.0)])  # 10.6 s with a pause in the middle
    calls = []

    class Model:
        def transcribe(self, clip, **kw):
            calls.append((round(len(clip) / SR, 1), kw["max_new_tokens"]))
            if len(calls) == 1:  # the whole clip: stuck in a loop until the cap
                return [_Seg([("আসলে", 0.0, 0.5), ("ডকার", 0.5, 1.0), ("ডিক্সম্যোক্সম্যোক্সম্যোক্সম্যো", 1.0, 9.0)],
                             kw["max_new_tokens"])], None
            return [_Seg([("ডকার", 0.1, 0.6), ("ডিপ্লয়", 0.6, 1.2)], 30)], None

    monkeypatch.setattr(stt, "load_audio", lambda p: audio)
    monkeypatch.setattr(stt, "speech_activity", lambda a: {"speech_ratio": 0.9, "noisy": False})
    monkeypatch.setattr(stt, "get_bn_model", lambda: Model())
    r = stt.transcribe("bn4.wav", "bn")
    assert calls[0] == (10.6, int(stt.BN_TOKENS_PER_SEC * 10.6) + 24) and len(calls) == 3
    assert r["quality"]["loops"] == 1 and r["quality"]["resplit"] == 1
    assert [w["word"] for w in r["words"]] == ["ডকার", "ডিপ্লয়", "ডকার", "ডিপ্লয়"]
    assert r["words"][2]["start"] > 5.0  # second half shifted to its place in the clip
