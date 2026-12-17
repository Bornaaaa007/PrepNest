"""Course viva: question bank, planner, scoring, session flow, weak-topic report. No network: speech is faked."""
import csv
from collections import Counter

import pytest
from fastapi.testclient import TestClient

from app.data import score_answer as sa
from app.main import app
from app.schemas import SpeechMetrics
from app.services import analysis, followup, scoring, viva

client = TestClient(app)
CSV = viva.CSV_PATH


def rows():
    return list(csv.DictReader(open(CSV, encoding="utf-8-sig", newline="")))


def test_csv_shape():
    r = rows()
    ids = [int(x["bank_question_id"]) for x in r]
    assert len(r) == len(set(ids)) and min(ids) >= 1001
    courses = viva._catalog().values()
    assert {x["course"].strip() for x in r} == {name for _, name, _ in courses}  # every CSV course is offered, nothing else
    for cid, name, t in courses:
        per = Counter(x["topic"] for x in r if x["course"].strip() == name)
        assert set(per) == set(t) and sum(per.values()) >= 6, (name, per)


def test_courses_come_from_csv_and_legacy_ids_are_kept():
    ids = viva.course_ids()
    assert len(ids) == len(set(ids)) >= 16 and {"c", "oop", "ds", "algo", "dbms", "os", "net", "se"} <= set(ids)
    assert viva.course_info("c")[1] == "Structured Programming (C)"
    assert viva.course_info("compiler-design")[1] == "Compiler Design"


@pytest.mark.parametrize("cid", viva.course_ids())
@pytest.mark.parametrize("n", [6, 8, 10])
def test_plan(cid, n):
    qs = viva.plan(cid, n)
    assert len(qs) == n and len({q.id for q in qs}) == n
    assert all(q.id.startswith("bank_") and q.source.value == "bank" and q.model_answer for q in qs)
    topics = viva.course_info(cid)[2]
    assert len({q.skill for q in qs}) >= min(n, len(topics)) - (1 if n < len(topics) else 0) or n >= len(topics)
    if n >= len(topics):
        assert {q.skill for q in qs} == set(topics)  # every topic once before any topic twice
    code = sum("\n" in q.text for q in qs)
    has_code = any(c.has_code_questions for c in viva.list_courses() if c.id == cid)
    assert code <= 2 and (code >= 1 if has_code else code == 0)
    d = [q.difficulty for q in qs]
    assert d == sorted(d)


def test_plan_excludes_recent_questions_but_falls_back_when_too_few_remain():
    first = viva.plan("os", 8)
    again = viva.plan("os", 8, exclude_ids=[q.id for q in first])
    assert not {q.id for q in first} & {q.id for q in again}
    everything = [f"bank_{r['bank_question_id']}" for r in rows() if r["course"] == "Operating Systems"]
    assert len(viva.plan("os", 8, exclude_ids=everything)) == 8


def test_scoring_bank_1001():
    q = viva.plan("c", 8)[0].model_copy(update={"id": "bank_1001"})
    row = sa.load_keywords(CSV)[1001]
    good = scoring.rubric_score(q, "In C, " + ", ".join(g[0] for g in row["_core"]) + ".")
    bad = scoring.rubric_score(q, "I like turtles and sunny weather")
    assert good.overall >= 3.5 > bad.overall and bad.missed_points and len(bad.missed_points) <= 5
    assert good.missed_points == []


def test_enrich_overrides_client_topic():
    q = viva.plan("c", 6)[0].model_copy(update={"skill": "Hacked", "difficulty": 5, "model_answer": "x"})
    e = viva.enrich(q)
    assert e.skill != "Hacked" and e.difficulty <= 3 and e.model_answer != "x"


def test_endpoints():
    r = client.get("/viva/courses").json()
    assert [c["id"] for c in r] == viva.course_ids() and sum(c["question_count"] for c in r) == len(rows())
    assert next(c for c in r if c["id"] == "c")["has_code_questions"] is True
    p = client.post("/viva/plan", json={"course": "dbms", "minutes": 20}).json()
    assert p["course"] == "dbms" and len(p["questions"]) == 10
    assert len(client.post("/viva/plan", json={"course": "dbms"}).json()["questions"]) == 8
    assert client.post("/viva/plan", json={"course": "nope"}).status_code == 404


def fake_speech(monkeypatch, texts):
    """texts: question id -> spoken answer (missing = the first core words only)."""
    async def analyse(audio, transcript, language, question=None):
        text = texts(question)
        m = SpeechMetrics(duration_sec=30, word_count=len(text.split()), wpm=140, filler_count=0, pause_count=0, longest_pause_sec=0.5)
        return {"transcript": text, "metrics": m, "quality": None}
    monkeypatch.setattr(analysis.speech, "analyse", analyse)


def start(**extra):
    body = {"user_id": "u1", "role": "Developer", "level": "junior", "minutes": 15, "course": "net", **extra}
    return client.post("/session/start", json=body)


def answer(sid, skipped=False):
    return client.post(f"/session/{sid}/answer", data={"skipped": str(skipped).lower()}, files=None if skipped else {"audio": ("a.webm", b"x", "audio/webm")}).json()


def test_unknown_course_is_422():
    assert start(course="nope").status_code == 422


def test_session_flow_report_and_no_followups(monkeypatch):
    async def boom(*a, **k):
        raise AssertionError("follow-ups must be off for a viva")
    monkeypatch.setattr(followup, "maybe_followup", boom)
    keys = sa.load_keywords(CSV)
    good = lambda q: ", ".join(g[0] for g in keys[int(q.id.removeprefix("bank_"))]["_core"] + keys[int(q.id.removeprefix("bank_"))]["_support"])
    r = start().json()
    sid, total = r["session_id"], r["total_questions"]
    assert total == 8
    sess = viva_session(sid)
    assert sess.skill_profile["course"] == "net"
    qs = list(sess.questions)
    cut = 6  # end early: the last two questions are never reached
    plan_topics = {q.id: q.skill for q in qs}
    # answer the first topic's questions well, one topic badly (nonsense), one skipped
    once = [q.id for q in qs[:cut] if [x.skill for x in qs[:cut]].count(q.skill) == 1]  # topics asked exactly once, so the verdict is clear
    bad_id, skip_id = once[0], once[1]
    fake_speech(monkeypatch, lambda q: "purple monkey dishwasher" if q.id == bad_id else good(q))
    for i in range(cut):
        a = answer(sid, skipped=(qs[i].id == skip_id))
        assert not a["done"] or i == total - 1
        if a["next_question"]:
            assert a["next_question"]["id"] == qs[i + 1].id  # never reordered, no inserted follow-up
    rep = client.post(f"/session/{sid}/finish").json()
    v = rep["viva"]
    assert v["course"] == "net" and v["course_name"] == "Computer Networks"
    by = {t["topic"]: t for t in v["topics"]}
    assert sum(t["asked"] for t in v["topics"]) == cut
    assert by[plan_topics[bad_id]]["status"] == "weak" and by[plan_topics[bad_id]]["missed_points"]
    assert by[plan_topics[skip_id]]["status"] == "weak" and by[plan_topics[skip_id]]["answered"] == 0
    scores = [t["score"] for t in v["topics"]]
    assert scores == sorted(scores) and v["weakest"] == v["topics"][0]["topic"] and v["strongest"] == v["topics"][-1]["topic"]
    strong = [t for t in v["topics"] if t["status"] == "strong"]
    assert strong and all(t["score"] >= 70 for t in strong)
    reached = {plan_topics[q.id] for q in qs[:cut]}
    assert set(v["not_covered"]) == set(viva.course_info("net")[2]) - reached
    assert any(t.startswith("Revise ") for t in rep["tips"]) and not any("project" in t for t in rep["tips"])
    assert client.post(f"/session/{sid}/finish").json()["viva"] == v  # idempotent


def viva_session(sid):
    from app.services.store import store
    return store.get_memory(sid)


def test_status_buckets():
    assert [viva.status_for(s) for s in (0, 39, 40, 69, 70, 100)] == ["weak", "weak", "revise", "revise", "strong", "strong"]


def test_job_interview_has_no_viva_block():
    sid = client.post("/session/start", json={"user_id": "u", "role": "Developer", "level": "junior"}).json()["session_id"]
    answer(sid, skipped=True)
    assert client.post(f"/session/{sid}/finish").json()["viva"] is None


def test_tts_reads_only_the_first_line_of_code_questions(monkeypatch):
    from app import config
    from app.schemas import Language
    from app.services import tts
    monkeypatch.setattr(config, "TTS_ENABLED", True)
    monkeypatch.setattr(config, "STT_URL", "https://s.example")
    q = next(q for c in viva.course_ids() for q in viva.plan(c, 10) if "\n" in q.text)
    url = tts.audio_url(q, Language.en)
    assert "printf" not in url and "code+is+on+your+screen" in url