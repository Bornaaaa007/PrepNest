"""Day 3 (Member 1): ranking, speech and scoring wired into one session. Speech is faked; ranking and the keyword scorer are real."""
import pytest
from fastapi.testclient import TestClient

from app import config
from app.data import score_answer as sa
from app.main import app
from app.schemas import Level, Question, Role, SpeechMetrics
from app.services import analysis, ranking, scoring

client = TestClient(app)
AUDIO = ("a.webm", b"x" * 2000, "audio/webm")
START = {"user_id": "u1", "role": "Developer", "level": "junior", "language": "en"}


def _fake_speech(text):
    async def analyse(audio, transcript, language, question=None):
        m = SpeechMetrics(duration_sec=40, word_count=len(text.split()), wpm=140, filler_count=0, pause_count=0, longest_pause_sec=0.5)
        return {"transcript": text, "metrics": m, "quality": None}
    return analyse


def _good_answer(q: Question) -> str:
    row = sa.load_keywords()[int(q.id)]
    groups = row["_core"] + row["_support"]
    return "In my project I would explain it like this: " + ", ".join(g[0] for g in groups) + "."


def test_ranked_questions_get_a_real_keyword_score(monkeypatch):
    plan = ranking.plan_questions(Role.developer, Level.junior, [], 7).questions
    q = next(x for x in plan if int(x.id) in sa.load_keywords())
    good = scoring.rubric_score(q, _good_answer(q))
    bad = scoring.rubric_score(q, "I do not know anything about this at all really")
    assert good is not None and bad is not None
    assert good.overall > bad.overall
    assert good.better_answer == q.model_answer and good.structure is None
    assert 0 <= good.overall <= 5


def test_non_bank_or_empty_answers_are_not_scored():
    q = Question(id="cv_1", text="t", type="technical", difficulty=2, source="cv", reason="r")
    assert scoring.rubric_score(q, "something") is None
    assert scoring.rubric_score(None, "something") is None
    bank = ranking.plan_questions(Role.developer, Level.junior, [], 3).questions[0]
    assert scoring.rubric_score(bank, "   ") is None


@pytest.mark.parametrize("n_minutes,expected", [(10, 5), (15, 7), (20, 10)])
def test_live_start_ranks_questions_on_the_server(monkeypatch, n_minutes, expected):
    monkeypatch.setattr(config, "MODE", "live")
    r = client.post("/session/start", json={**START, "minutes": n_minutes}).json()
    assert r["total_questions"] == expected
    assert r["question"]["source"] == "bank"


def test_stub_mode_start_keeps_the_fixed_questions(monkeypatch):
    monkeypatch.setattr(config, "MODE", "stub")
    assert client.post("/session/start", json=START).json()["question"]["id"] == "q1"


def test_checkpoint_one_full_interview(monkeypatch):
    """start (ranked) -> every answer transcribed and scored -> finish -> report, nothing fixed."""
    monkeypatch.setattr(config, "MODE", "live")
    s = client.post("/session/start", json={**START, "minutes": 10}).json()
    sid, q = s["session_id"], Question(**s["question"])
    scores = []
    for _ in range(s["total_questions"]):
        monkeypatch.setattr(analysis.speech, "analyse", _fake_speech(_good_answer(q) if int(q.id) in sa.load_keywords() else "my answer"))
        r = client.post(f"/session/{sid}/answer", files={"audio": AUDIO}, data={"language": "en"}).json()
        assert r["question_id"] == q.id and r["transcript"] and r["delivery_score"] is not None
        scores.append(r["score"]["overall"])
        if r["next_question"]:
            q = Question(**r["next_question"])
    assert r["done"] is True
    rep = client.post(f"/session/{sid}/finish").json()
    assert 0 < rep["overall"] <= 100 and len(rep["answers"]) == s["total_questions"]
    assert client.get(f"/reports/{sid}").json()["overall"] == rep["overall"]
    keyword_scored = [a for a in rep["answers"] if a["score"]["structure"] is None]
    assert keyword_scored, "at least one bank question should have a real keyword score"
