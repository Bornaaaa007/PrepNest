"""POST /session/start saves the session under the signed-in user, never under a user_id the caller makes up."""
import uuid

import pytest
from fastapi.testclient import TestClient

from app import config
from app.main import app
from app.routers import session as session_router
from app.services import limits
from app.services.store import store

client = TestClient(app)
BODY = {"role": "Developer", "level": "junior"}
ME = str(uuid.uuid4())
SOMEONE_ELSE = str(uuid.uuid4())


@pytest.fixture
def signed_in(monkeypatch):
    monkeypatch.setattr(config, "SUPABASE_URL", "http://supabase.test")
    monkeypatch.setattr(config, "SUPABASE_SERVICE_ROLE_KEY", "service-key")

    async def fake_user_id(authorization=None):
        return ME

    monkeypatch.setattr(session_router, "current_user_id", fake_user_id)
    seen = []

    async def spy(request, user_id):
        seen.append(user_id)

    monkeypatch.setattr(limits, "check_start", spy)
    return seen


def test_token_wins_over_the_body_user_id(signed_in):
    r = client.post("/session/start", json={"user_id": SOMEONE_ELSE, **BODY}, headers={"Authorization": "Bearer t"})
    assert r.status_code == 200, r.text
    assert signed_in == [ME]


def test_real_account_id_without_a_token_is_refused(monkeypatch):
    monkeypatch.setattr(store, "db", object())  # database configured: uuid ids would be saved
    r = client.post("/session/start", json={"user_id": SOMEONE_ELSE, **BODY})
    assert r.status_code == 401


def test_guest_id_without_a_token_still_works(monkeypatch):
    monkeypatch.setattr(store, "db", object())
    r = client.post("/session/start", json={"user_id": "demo-user", **BODY})
    assert r.status_code == 200, r.text
