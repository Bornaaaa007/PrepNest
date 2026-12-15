"""PrepQuest progress: the login check (services/auth.py) and the tick helpers (services/prepquest_store.py).
Supabase is faked with an httpx.MockTransport that behaves like PostgREST for this one table."""
import asyncio

import httpx
import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient

from app import config, logging_setup
from app.services import auth, prepquest_store as pq

UID = "11111111-1111-1111-1111-111111111111"
OTHER = "22222222-2222-2222-2222-222222222222"


class FakeSupabase:
    def __init__(self):
        self.rows: list[dict] = []
        self.down = False
        self.tokens = {"good-token": UID}
        self.calls: list[httpx.Request] = []

    def __call__(self, req: httpx.Request) -> httpx.Response:
        self.calls.append(req)
        if self.down:
            return httpx.Response(500, text="boom")
        if req.url.path == "/auth/v1/user":
            token = req.headers["authorization"].split(" ", 1)[1]
            return httpx.Response(200, json={"id": self.tokens[token]}) if token in self.tokens else httpx.Response(401, json={"msg": "bad"})
        q = dict(req.url.params)
        uid = q.get("user_id", "").removeprefix("eq.")
        if req.method == "GET":
            rows = sorted((r for r in self.rows if r["user_id"] == uid), key=lambda r: r["solved_at"], reverse=True)
            return httpx.Response(200, json=[{"problem_id": r["problem_id"], "solved_at": r["solved_at"]} for r in rows])
        if req.method == "POST":
            import json

            body = json.loads(req.content)
            if not any(r["user_id"] == body["user_id"] and r["problem_id"] == body["problem_id"] for r in self.rows):
                self.rows.append({**body, "solved_at": f"2026-12-14T09:{len(self.rows):02d}:00Z"})
            return httpx.Response(201)
        if req.method == "DELETE":
            pid = q["problem_id"].removeprefix("eq.")
            self.rows = [r for r in self.rows if not (r["user_id"] == uid and r["problem_id"] == pid)]
            return httpx.Response(204)
        return httpx.Response(405)


@pytest.fixture
def sb(monkeypatch):
    fake = FakeSupabase()
    monkeypatch.setattr(config, "SUPABASE_URL", "https://x.supabase.co")
    monkeypatch.setattr(config, "SUPABASE_SERVICE_ROLE_KEY", "service-key")
    monkeypatch.setattr(pq, "_transport", httpx.MockTransport(fake))
    monkeypatch.setattr(auth, "_transport", httpx.MockTransport(fake))
    monkeypatch.setattr(auth, "_cache", {})
    return fake


def run(coro):
    return asyncio.run(coro)


def test_tick_then_list(sb):
    run(pq.mark_solved(UID, "lc-two-sum"))
    assert [r["problem_id"] for r in run(pq.list_solved(UID))] == ["lc-two-sum"]
    assert sb.rows[0]["user_id"] == UID


def test_double_tick_is_fine(sb):
    run(pq.mark_solved(UID, "lc-two-sum"))
    run(pq.mark_solved(UID, "lc-two-sum"))
    assert len(run(pq.list_solved(UID))) == 1
    post = next(c for c in sb.calls if c.method == "POST")
    assert "ignore-duplicates" in post.headers["prefer"]


def test_untick_and_untick_when_not_ticked(sb):
    run(pq.mark_solved(UID, "lc-two-sum"))
    run(pq.unmark_solved(UID, "lc-two-sum"))
    assert run(pq.list_solved(UID)) == []
    run(pq.unmark_solved(UID, "lc-two-sum"))  # nothing to remove: no error


def test_users_only_see_their_own_ticks(sb):
    run(pq.mark_solved(UID, "a"))
    run(pq.mark_solved(OTHER, "b"))
    assert [r["problem_id"] for r in run(pq.list_solved(UID))] == ["a"]
    run(pq.unmark_solved(UID, "b"))  # cannot remove someone else's tick
    assert [r["problem_id"] for r in run(pq.list_solved(OTHER))] == ["b"]


def test_newest_first(sb):
    run(pq.mark_solved(UID, "first"))
    run(pq.mark_solved(UID, "second"))
    assert [r["problem_id"] for r in run(pq.list_solved(UID))] == ["second", "first"]


@pytest.mark.parametrize("call", [lambda: pq.list_solved(UID), lambda: pq.mark_solved(UID, "x"), lambda: pq.unmark_solved(UID, "x")])
def test_supabase_down_raises_503_not_silence(sb, call):
    sb.down = True
    with pytest.raises(Exception) as e:
        run(call())
    assert e.value.status_code == 503


def test_network_failure_raises_503(sb, monkeypatch):
    def boom(req):
        raise httpx.ConnectError("no route")

    monkeypatch.setattr(pq, "_transport", httpx.MockTransport(boom))
    with pytest.raises(Exception) as e:
        run(pq.mark_solved(UID, "x"))
    assert e.value.status_code == 503


def test_not_configured_raises_503(monkeypatch):
    monkeypatch.setattr(config, "SUPABASE_URL", "")
    with pytest.raises(Exception) as e:
        run(pq.list_solved(UID))
    assert e.value.status_code == 503


# ---------- the login check, through a tiny app that has the API's error handlers

def _app():
    app = FastAPI()
    logging_setup.install(app)

    @app.get("/whoami")
    async def whoami(user_id: str = Depends(auth.current_user_id)):
        return {"user_id": user_id}

    return TestClient(app)


def test_valid_token_returns_the_profile_id(sb):
    r = _app().get("/whoami", headers={"Authorization": "Bearer good-token"})
    assert r.status_code == 200 and r.json() == {"user_id": UID}


def test_valid_token_is_cached(sb):
    c = _app()
    for _ in range(3):
        c.get("/whoami", headers={"Authorization": "Bearer good-token"})
    assert sum(1 for x in sb.calls if x.url.path == "/auth/v1/user") == 1


def test_missing_token_is_401_in_the_one_error_format(sb):
    r = _app().get("/whoami")
    body = r.json()
    assert r.status_code == 401 and body["detail"] == "Sign in to save progress." and "request_id" in body


@pytest.mark.parametrize("header", ["Basic abc", "Bearer ", "good-token"])
def test_malformed_header_is_401(sb, header):
    assert _app().get("/whoami", headers={"Authorization": header}).status_code == 401


def test_expired_or_made_up_token_is_401(sb):
    r = _app().get("/whoami", headers={"Authorization": "Bearer made-up"})
    assert r.status_code == 401 and "expired" in r.json()["detail"]


def test_auth_without_supabase_is_503(monkeypatch):
    monkeypatch.setattr(config, "SUPABASE_URL", "")
    r = _app().get("/whoami", headers={"Authorization": "Bearer good-token"})
    assert r.status_code == 503 and "request_id" in r.json()


def test_auth_service_failing_is_503_not_401(sb):
    sb.down = True
    assert _app().get("/whoami", headers={"Authorization": "Bearer good-token"}).status_code == 503
