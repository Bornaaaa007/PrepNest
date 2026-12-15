"""Delivery score and feedback (delivery.py). The JSON fixtures in tests/data are real speech-service output
for synthetic answers (Edge neural voice, with a 3-second pause cut in), recorded on Dec 13."""
import json
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient

from app import config
from app.main import app
from app.schemas import AnswerResponse, PostureSummary, SpeechMetrics
from app.services import delivery, speech, stt

DATA = Path(__file__).parent / "data"
client = TestClient(app)
AUDIO = ("answer.webm", b"\x1aE\xdf\xa3fake-audio", "audio/webm")


def metrics(**kw) -> SpeechMetrics:
    base = dict(duration_sec=60, word_count=140, wpm=140, filler_count=0, fillers={}, pause_count=0, longest_pause_sec=1.0)
    return SpeechMetrics(**{**base, **kw})


def fixture(name):
    result = json.loads((DATA / name).read_text(encoding="utf-8"))
    return result, speech.metrics_from(result, result["language"])[1]


def test_a_steady_answer_scores_high():
    score, fb = delivery.rate(metrics())
    assert score == 100 and fb == "Clear, steady delivery. Keep it up."


@pytest.mark.parametrize("wpm,expected", [(140, 100), (160, 100), (170, 80), (100, 60), (60, 0)])
def test_pace_part(wpm, expected):
    assert delivery._parts(metrics(wpm=wpm), "en", None)["pace"] == expected


def test_pace_targets_differ_for_bangla():
    assert delivery.pace_label(110, "en") == "slow" and delivery.pace_label(110, "bn") == "good"
    assert delivery.pace_label(150, "bn") == "fast"
    _, fb = delivery.rate(metrics(wpm=80, word_count=80), "bn")
    assert "ধীর" in fb and "95 থেকে 135" in fb


def test_fast_and_filler_heavy_answer_gets_both_tips_weakest_first():
    m = metrics(wpm=190, filler_count=10, fillers={"um": 6, "basically": 4})
    score, fb = delivery.rate(m)
    parts = delivery._parts(m, "en", None)
    assert parts["pace"] == 40 and parts["fillers"] == pytest.approx(48.6, abs=0.1)
    assert score == round((30 * 40 + 25 * parts["fillers"] + 20 * 100) / 75)
    # praise for the good part first, then the weakest part, then the next one
    assert fb.startswith("Smooth, with no long pauses. You spoke at 190 words per minute, a bit fast")
    assert fb.endswith('You used 10 filler words ("um", "basically"). When you need a moment, pause silently instead.')


def test_long_pauses_are_penalised():
    score, fb = delivery.rate(metrics(pause_count=3, longest_pause_sec=8.0))
    assert delivery._parts(metrics(pause_count=3, longest_pause_sec=8.0), "en", None)["pauses"] == 20  # 3 per minute x 20, and 4 s past the 4 s mark x 5
    assert "3 time(s), the longest for 8 seconds" in fb and score < 85


def test_grammar_counts_only_when_present():
    m = metrics(grammar_score=40, grammar_errors_per_100_words=10, grammar_tip='Say "have" instead of "has".')
    score, fb = delivery.rate(m)
    assert score == round((75 * 100 + 15 * 40) / 90)  # pace, fillers, pauses at 100; grammar 40
    assert 'Say "have" instead of "has".' in fb


def test_posture_score_and_tip():
    p = PostureSummary(upright_pct=50, eye_contact_pct=90, fidget_count=0, seconds=60)
    assert delivery.posture_score(p) == 70
    assert delivery.posture_score(PostureSummary(upright_pct=80)) == 80
    assert delivery.posture_score(PostureSummary(fidget_count=3)) is None
    fidgety = PostureSummary(upright_pct=90, eye_contact_pct=90, fidget_count=12, seconds=60)
    assert delivery.posture_score(fidgety) == 60  # 12 per minute: 10 over the allowance of 2, capped at 30 off
    _, fb = delivery.rate(metrics(), "en", p)
    assert fb == "Good pace. Sit upright and look at the camera (50% upright)."
    _, fb = delivery.rate(metrics(), "en", fidgety)
    assert "keep your hands and head still (12 fidgets)" in fb


def test_short_answer_is_capped_and_told_to_say_more():
    score, fb = delivery.rate(metrics(duration_sec=5, word_count=10, wpm=150))
    assert score == 60 and fb.startswith("Your answer was very short (4 seconds)")


def test_silent_and_unreadable_clips():
    silent = metrics(word_count=0, wpm=None, duration_sec=4)
    assert delivery.rate(silent) == (None, delivery.TEXT["en"]["silent"])
    assert delivery.rate(silent, "bn", quality={"unreadable": True}) == (None, delivery.TEXT["bn"]["unreadable"])


def test_noise_is_mentioned_without_a_penalty():
    clean, _ = delivery.rate(metrics())
    noisy, fb = delivery.rate(metrics(), quality={"noisy": True})
    assert noisy == clean and fb.endswith("a quieter room will make you easier to hear.")


def test_real_bangla_answer_with_a_pause():
    result, m = fixture("bn_process_thread_pause.json")
    assert m.pause_count == 1 and 2.5 < m.longest_pause_sec < 3.5  # the 3-second cut, measured from the audio
    assert m.fillers == {"আসলে": 1} and 110 < m.wpm < 140
    score, fb = delivery.rate(m, "bn")
    assert 80 <= score <= 95  # one 3-second pause in a good-paced answer costs a little, without a tip
    assert fb == "পরিষ্কার ও সাবলীল উপস্থাপনা। এভাবেই চালিয়ে যান।"
    # two more long pauses in the same answer do get a tip
    score2, fb2 = delivery.rate(m.model_copy(update={"pause_count": 3, "longest_pause_sec": 6.0}), "bn")
    assert score2 < score and "3 বার ২ সেকেন্ডের বেশি থেমেছেন, সবচেয়ে লম্বা বিরতি 6 সেকেন্ড" in fb2


def test_real_english_answer_with_a_pause():
    _, m = fixture("en_list_tuple_pause.json")
    assert m.pause_count == 1 and m.fillers == {"um": 1, "uh": 1, "basically": 1}
    score, fb = delivery.rate(m, "en")
    assert 70 <= score <= 85  # 3 fillers in 39 words
    assert fb == 'Good pace. You used 3 filler words ("um", "uh"). When you need a moment, pause silently instead.'


def test_real_short_bangla_answer():
    _, m = fixture("bn_project_short.json")
    score, fb = delivery.rate(m, "bn")
    assert score <= 60 and fb.startswith("উত্তরটা খুব ছোট ছিল")


def test_answer_endpoint_fills_delivery_fields(monkeypatch):
    result, _ = fixture("bn_process_thread_pause.json")
    monkeypatch.setattr(config, "STT_ENABLED", True)
    monkeypatch.setattr(config, "STT_URL", "https://prepnest--prepnest-stt.modal.run")
    monkeypatch.setattr(stt, "_client", httpx.AsyncClient(transport=httpx.MockTransport(lambda r: httpx.Response(200, json=result))))
    posture = json.dumps({"upright_pct": 85, "eye_contact_pct": 80, "fidget_count": 1, "seconds": 15})
    r = client.post("/session/x/answer", files={"audio": AUDIO}, data={"language": "bn", "posture": posture})
    a = AnswerResponse(**r.json())
    assert a.delivery_score is not None and 0 <= a.delivery_score <= 100
    assert a.delivery_feedback == delivery.TEXT["bn"]["all_good"]
    assert a.posture.fidget_count == 1


def test_report_tips_follow_the_interview_language():
    from app.services.reporting import TIPS

    assert TIPS["en"].keys() == TIPS["bn"].keys()
    for lang in ("en", "bn"):
        sid = client.post("/session/start", json={"user_id": "u1", "role": "Developer", "level": "junior", "language": lang}).json()["session_id"]
        client.post(f"/session/{sid}/answer", data={"skipped": "true"})
        tips = client.post(f"/session/{sid}/finish").json()["tips"]
        assert tips[0] == TIPS[lang]["unanswered"].format(n=5)
        assert len(tips) == 3
