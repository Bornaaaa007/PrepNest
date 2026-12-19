"""Day 2 (Member 1): session state machine, saved rows, restart recovery, request logging, error format."""
import asyncio
import uuid

import pytest
from fastapi.testclient import TestClient

from app import config
from app.main import app
from app.routers import session as session_router
from app.schemas import AnswerResponse, Report
from app.services import sessions
from app.services.store import SessionStore, store

client = TestClient(app)


@pytest.fixture(autouse=True)
def _token_is_the_user_id(monkeypatch):
    """Session start takes the user id from the login token. In these tests the token is simply the user id."""
    monkeypatch.setattr(config, "SUPABASE_URL", "http://supabase.test")
    monkeypatch.setattr(config, "SUPABASE_SERVICE_ROLE_KEY", "service-key")

    async def fake_user_id(authorization=None):
        return authorization.split(" ", 1)[1]

    monkeypatch.setattr(session_router, "current_user_id", fake_user_id)
AUDIO = ("a.webm", b"\x1aE\xdf\xa3fake", "audio/webm")
USER = str(uuid.uuid4())


class FakeDB:
    """Stands in for Supabase: keeps rows in dicts and mimics upsert / patch / select."""

    def __init__(self):
        self.tables: dict[str, list[dict]] = {}
        self.fail = False

    async def upsert(self, table, row, conflict):
        if self.fail:
            raise RuntimeError("db down")
        keys = conflict.split(",")
        rows = self.tables.setdefault(table, [])
        for r in rows:
            if all(r.get(k) == row.get(k) for k in keys):
                r.update(row)
                return
        rows.append(dict(row))

    async def patch(self, table, match, values):
        if self.fail:
            raise RuntimeError("db down")
        for r in self.tables.get(table, []):
            if all(r.get(k) == v for k, v in match.items()):
                r.update(values)

    async def select(self, table, params):
        if self.fail:
            raise RuntimeError("db down")
        rows = list(self.tables.get(table, []))
        for k, v in params.items():
            if isinstance(v, str) and v.startswith("eq."):
                rows = [r for r in rows if str(r.get(k)) == v[3:]]
        if params.get("order", "").startswith("question_index"):
            rows.sort(key=lambda r: r["question_index"])
        return rows

    async def aclose(self):
        pass


@pytest.fixture
def db(monkeypatch):
    fake = FakeDB()
    monkeypatch.setattr(store, "db", fake)
    monkeypatch.setattr(store, "sessions", {})
    return fake


def qs(n):
    return [{"id": f"c{i}", "text": f"Q{i}?", "type": "technical", "difficulty": 2, "source": "bank" if i % 2 == 0 else "local", "reason": "r"} for i in range(n)]


def start(user=USER, n=3):
    r = client.post("/session/start", json={"user_id": user, "role": "Developer", "level": "junior", "minutes": 10, "questions": qs(n)},
                    headers={"Authorization": f"Bearer {user}"})
    assert r.status_code == 200, r.text
    return r.json()["session_id"]


def answer(sid, **kw):
    return client.post(f"/session/{sid}/answer", files={"audio": AUDIO}, data=kw)


def test_start_and_answers_save_real_rows(db):
    sid = start()
    s = db.tables["interview_sessions"][0]
    assert s["id"] == sid and s["user_id"] == USER and s["status"] == "active" and s["total_questions"] == 3
    assert [q["id"] for q in s["question_plan"]] == ["c0", "c1", "c2"]
    answer(sid, posture='{"upright_pct": 70}')
    client.post(f"/session/{sid}/answer", data={"skipped": "true"})
    rows = db.tables["session_answers"]
    assert [r["question_index"] for r in rows] == [0, 1]
    assert rows[0]["score"]["overall"] > 0 and rows[0]["posture"]["upright_pct"] == 70 and rows[0]["question_source"] == "bank"
    assert rows[1]["transcript"] == "" and rows[1]["question_source"] == "local"
    assert rows[0]["delivery_feedback"] and rows[1]["delivery_feedback"] is None
    assert db.tables["interview_sessions"][0]["current_index"] == 2


def test_finish_writes_report_and_headline_numbers(db):
    sid = start(n=2)
    answer(sid, posture='{"upright_pct": 80}')
    answer(sid)
    rep = Report(**client.post(f"/session/{sid}/finish").json())
    assert db.tables["session_reports"][0]["overall"] == rep.overall
    s = db.tables["interview_sessions"][0]
    assert s["status"] == "finished" and s["overall_score"] == rep.overall and s["finished_at"]
    assert s["posture_score"] == 80 and s["filler_count"] == rep.delivery.fillers
    again = client.post(f"/session/{sid}/finish").json()  # idempotent
    assert again["overall"] == rep.overall and len(db.tables["session_reports"]) == 1
    assert Report(**client.get(f"/reports/{sid}").json()).session_id == sid


def test_report_is_built_from_stored_answers(db):
    sid = start(n=3)
    answer(sid)
    client.post(f"/session/{sid}/answer", data={"skipped": "true"})
    rep = Report(**client.post(f"/session/{sid}/finish").json())  # ended early: 2 of 3 answered
    assert [a.question.id for a in rep.answers] == ["c0", "c1"]
    assert rep.answers[1].transcript == "" and rep.answers[1].score.overall == 0
    assert rep.answers[0].delivery_feedback and rep.answers[1].delivery_feedback is None
    assert len(rep.tips) == 3 and any("without an answer" in t for t in rep.tips)
    assert rep.delivery.words == 78 and rep.delivery.pace == "good"
    assert rep.progress == [rep.overall]


def test_progress_lists_previous_sessions_of_the_same_user(db):
    first = []
    for _ in range(2):
        sid = start(n=1)
        answer(sid)
        first.append(Report(**client.post(f"/session/{sid}/finish").json()))
    assert first[1].progress == [first[0].overall, first[1].overall]


def test_state_machine_rejects_out_of_order_calls(db):
    sid = start(n=1)
    assert answer(sid).json()["done"] is True
    r = answer(sid)
    assert r.status_code == 409
    client.post(f"/session/{sid}/finish")
    late = answer(sid)
    assert late.status_code == 409 and "finished" in late.json()["detail"]
    assert len(db.tables["session_answers"]) == 1


def test_session_survives_a_server_restart(db):
    sid = start(n=3)
    answer(sid)
    store.sessions.clear()  # what a Render restart does
    r = answer(sid)
    assert r.status_code == 200 and r.json()["question_id"] == "c1"
    store.sessions.clear()
    rep = Report(**client.post(f"/session/{sid}/finish").json())
    assert [a.question.id for a in rep.answers] == ["c0", "c1"]
    store.sessions.clear()
    assert Report(**client.get(f"/reports/{sid}").json()).overall == rep.overall  # read back from the database


def test_database_failure_never_breaks_the_interview(db):
    db.fail = True
    sid = start(n=2)
    assert answer(sid).status_code == 200 and answer(sid).status_code == 200
    assert client.post(f"/session/{sid}/finish").status_code == 200
    assert db.tables == {}


def test_non_uuid_user_stays_in_memory(db):
    sid = start(user="demo-user")
    assert answer(sid).status_code == 200
    assert db.tables == {}


def test_live_mode_unknown_session_is_404_not_fake_data(monkeypatch):
    monkeypatch.setattr(config, "MODE", "live")
    for r in (answer("nope"), client.post("/session/nope/finish"), client.get("/reports/nope")):
        assert r.status_code == 404 and "request_id" in r.json()


def test_double_submit_saves_each_question_once(db):
    sid = start(n=3)

    async def go():
        sess = await sessions.find(sid)
        from app.schemas import Language
        return await asyncio.gather(*[sessions.answer(sess, b"x", False, Language.en, None) for _ in range(3)])

    out = asyncio.run(go())
    assert sorted(o.question_id for o in out) == ["c0", "c1", "c2"]
    assert [r["question_index"] for r in db.tables["session_answers"]] == [0, 1, 2]


def test_request_id_header_and_error_shape():
    r = client.get("/health", headers={"X-Request-ID": "abc123"})
    assert r.headers["x-request-id"] == "abc123"
    bad = client.post("/session/start", json={"user_id": "u", "role": "Chef", "level": "mid"})
    body = bad.json()
    assert bad.status_code == 422 and isinstance(body["detail"], str) and body["detail"].startswith("Invalid request")
    assert body["request_id"] == bad.headers["x-request-id"] and body["errors"]
    missing = client.post("/session/x/answer")
    assert missing.status_code == 422 and isinstance(missing.json()["detail"], str)
    notfound = client.get("/nope")
    assert notfound.status_code == 404 and notfound.json()["request_id"]


def test_unhandled_error_returns_clean_500(monkeypatch):
    async def boom(*a, **k):
        raise RuntimeError("secret internals")

    monkeypatch.setattr(sessions, "start", boom)
    c = TestClient(app, raise_server_exceptions=False)
    r = c.post("/session/start", json={"user_id": "u", "role": "IT", "level": "mid"})
    assert r.status_code == 500 and "secret" not in r.text and r.json()["request_id"]


def test_requests_are_logged_with_the_request_id(caplog):
    import logging

    root = logging.getLogger("prepnest")
    root.propagate = True  # so caplog can see it; restored below
    try:
        with caplog.at_level(logging.INFO, logger="prepnest"):
            client.post("/session/start", json={"user_id": "u", "role": "IT", "level": "mid"}, headers={"X-Request-ID": "rid42"})
    finally:
        root.propagate = False
    msgs = [r.getMessage() for r in caplog.records]
    assert any("POST /session/start -> 200" in m for m in msgs)
    assert any(r.request_id == "rid42" for r in caplog.records if r.name == "prepnest.session")


def test_supabase_client_sends_postgrest_requests():
    """The real SupabaseDB class: right URL, auth headers, upsert conflict target and filters."""
    import httpx
    from app.services.store import SupabaseDB

    seen = []

    def handler(req: httpx.Request):
        seen.append(req)
        return httpx.Response(200, json=[{"id": "x"}] if req.method == "GET" else None)

    async def go():
        db = SupabaseDB("https://proj.supabase.co/", "KEY")
        db._client = httpx.AsyncClient(transport=httpx.MockTransport(handler), headers=db.headers)
        await db.upsert("session_answers", {"a": 1}, "session_id,question_index")
        await db.patch("interview_sessions", {"id": "s1"}, {"status": "finished"})
        rows = await db.select("interview_sessions", {"id": "eq.s1", "select": "*"})
        await db.aclose()
        return rows

    assert asyncio.run(go()) == [{"id": "x"}]
    up, patch, get = seen
    assert str(up.url) == "https://proj.supabase.co/rest/v1/session_answers?on_conflict=session_id%2Cquestion_index"
    assert up.headers["apikey"] == "KEY" and up.headers["authorization"] == "Bearer KEY"
    assert "merge-duplicates" in up.headers["prefer"]
    assert patch.method == "PATCH" and "id=eq.s1" in str(patch.url)
    assert get.method == "GET"


def test_supabase_error_status_raises():
    import httpx
    from app.services.store import SupabaseDB

    async def go():
        db = SupabaseDB("https://p.supabase.co", "K")
        db._client = httpx.AsyncClient(transport=httpx.MockTransport(lambda r: httpx.Response(401, text="bad key")))
        await db.upsert("t", {}, "id")

    with pytest.raises(RuntimeError, match="401"):
        asyncio.run(go())
