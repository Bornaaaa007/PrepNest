"""Day 4 (Member 1): rate limits and per-user quota on POST /session/start (services/limits.py)."""
import uuid
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app import config
from app.main import app
from app.routers import session as session_router
from app.services import limits
from app.services.store import store

client = TestClient(app)


@pytest.fixture(autouse=True)
def _token_is_the_user_id(monkeypatch):
    """Session start takes the user id from the login token. In these tests the token is simply the user id."""
    monkeypatch.setattr(config, "SUPABASE_URL", "http://supabase.test")
    monkeypatch.setattr(config, "SUPABASE_SERVICE_ROLE_KEY", "service-key")

    async def fake_user_id(authorization=None):
        return authorization.split(" ", 1)[1]

    monkeypatch.setattr(session_router, "current_user_id", fake_user_id)
BODY = {"role": "Developer", "level": "junior"}
FREE_USER = str(uuid.uuid4())
PAID_USER = str(uuid.uuid4())


class Clock:
    def __init__(self):
        self.t = 1_800_000_000.0

    def __call__(self):
        return self.t


@pytest.fixture
def on(monkeypatch):
    """Limits switched on, small numbers, a clock the test controls."""
    clock = Clock()
    monkeypatch.setattr(config, "RATE_LIMIT_ENABLED", True)
    monkeypatch.setattr(config, "RATE_LIMIT_IP_PER_10MIN", 6)
    monkeypatch.setattr(config, "RATE_LIMIT_USER_PER_10MIN", 3)
    monkeypatch.setattr(config, "QUOTA_FREE_PER_DAY", 4)
    monkeypatch.setattr(config, "QUOTA_PAID_PER_DAY", 8)
    monkeypatch.setattr(config, "TRUSTED_PROXY_HOPS", 1)
    monkeypatch.setattr(limits, "_now", clock)
    limits.reset()
    return clock


def start(user, ip="1.1.1.1"):
    # Render appends the caller's address to X-Forwarded-For; anything the caller wrote sits to its left.
    return client.post("/session/start", json={"user_id": user, **BODY}, headers={"X-Forwarded-For": ip, "Authorization": f"Bearer {user}"})


def test_off_means_no_limit():
    limits.reset()
    assert all(start("u-off").status_code == 200 for _ in range(30))


def test_burst_limit_per_user_with_retry_after(on):
    assert [start("u1").status_code for _ in range(3)] == [200, 200, 200]
    r = start("u1")
    assert r.status_code == 429
    assert "wait" in r.json()["detail"] and r.json()["request_id"]
    assert 1 <= int(r.headers["Retry-After"]) <= 600
    assert start("u2").status_code == 200  # another user is not affected


def test_burst_window_slides(on):
    for _ in range(3):
        start("u1")
    assert start("u1").status_code == 429
    on.t += 601
    assert start("u1").status_code == 200


def test_daily_quota_free_then_resets(on):
    for _ in range(4):
        assert start("u1").status_code == 200
        on.t += 700  # outside the 10 minute burst window each time
    r = start("u1")
    assert r.status_code == 429
    assert "4 interviews for today" in r.json()["detail"] and "Buy a pack" in r.json()["detail"]
    on.t += 24 * 3600
    assert start("u1").status_code == 200


def test_paid_user_gets_the_higher_cap(on, monkeypatch):
    async def tier(uid):
        return "paid"

    monkeypatch.setattr(limits, "tier_of", tier)
    for _ in range(8):
        assert start("u1").status_code == 200
        on.t += 700
    r = start("u1")
    assert r.status_code == 429 and "Buy a pack" not in r.json()["detail"]


def test_ip_limit_counts_everyone_behind_one_address(on):
    for i in range(6):
        assert start(f"user-{i}").status_code == 200
    r = start("user-7")
    assert r.status_code == 429 and "your network" in r.json()["detail"]
    assert start("user-7", ip="2.2.2.2").status_code == 200


def test_spoofed_forwarded_for_does_not_dodge_the_ip_limit(on):
    # The caller writes the left entries; Render adds the real address on the right.
    for i in range(6):
        assert client.post("/session/start", json={"user_id": f"s{i}", **BODY}, headers={"X-Forwarded-For": f"9.9.9.{i}, 3.3.3.3"}).status_code == 200
    r = client.post("/session/start", json={"user_id": "s7", **BODY}, headers={"X-Forwarded-For": "9.9.9.99, 3.3.3.3"})
    assert r.status_code == 429


def test_no_proxy_uses_the_socket_address(on, monkeypatch):
    monkeypatch.setattr(config, "TRUSTED_PROXY_HOPS", 0)
    for i in range(6):
        assert client.post("/session/start", json={"user_id": f"n{i}", **BODY}, headers={"X-Forwarded-For": f"7.7.7.{i}"}).status_code == 200
    assert client.post("/session/start", json={"user_id": "n9", **BODY}, headers={"X-Forwarded-For": "8.8.8.8"}).status_code == 429


def test_demo_account_is_exempt_from_user_limits_but_not_the_ip_limit(on):
    codes = [start("demo-user").status_code for _ in range(6)]
    assert codes == [200] * 6
    assert start("demo-user").status_code == 429  # 7th from the same address


def test_parallel_burst_cannot_all_pass(on):
    import concurrent.futures as cf

    with cf.ThreadPoolExecutor(8) as pool:
        codes = sorted(f.result().status_code for f in [pool.submit(start, "race") for _ in range(8)])
    assert codes.count(200) == 3 and codes.count(429) == 5


class FakeDB:
    def __init__(self, started=(), profile=None, fail=False):
        self.started, self.profile, self.fail = list(started), profile, fail

    async def select(self, table, params):
        if self.fail:
            raise RuntimeError("db down")
        if table == "profiles":
            return [{"data": self.profile}] if self.profile is not None else []
        return [{"started_at": s} for s in self.started]

    async def upsert(self, *a, **k):
        pass

    async def patch(self, *a, **k):
        pass


def test_restart_recovers_the_last_24_hours_from_the_database(on, monkeypatch):
    when = datetime.fromtimestamp(on.t - 3600, timezone.utc).isoformat()
    monkeypatch.setattr(store, "db", FakeDB(started=[when] * 4, profile={}))
    r = start(FREE_USER)
    assert r.status_code == 429 and "4 interviews" in r.json()["detail"]


def test_paid_profile_and_org_profile_are_read_from_the_database(on, monkeypatch):
    monkeypatch.setattr(store, "db", FakeDB(profile={"tier": "paid"}))
    assert limits_tier(PAID_USER) == "paid"
    limits.reset()
    monkeypatch.setattr(store, "db", FakeDB(profile={"org": {"name": "X"}}))
    assert limits_tier(PAID_USER) == "paid"
    limits.reset()
    monkeypatch.setattr(store, "db", FakeDB(profile={"name": "A"}))
    assert limits_tier(PAID_USER) == "free"


def limits_tier(uid):
    import asyncio

    return asyncio.run(limits.tier_of(uid))


def test_database_down_never_blocks_a_start(on, monkeypatch):
    monkeypatch.setattr(store, "db", FakeDB(fail=True))
    assert limits_tier(PAID_USER) == "paid"  # unreadable profile: the generous cap
    assert start(PAID_USER).status_code == 200
