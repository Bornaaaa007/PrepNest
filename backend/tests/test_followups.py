"""Follow-up endpoint tests. Gemini is faked, so no key or internet is needed."""
import json

import httpx
from fastapi.testclient import TestClient

from app.main import app
from app.routers import followups

client = TestClient(app)
BODY = {"role": "Developer", "bank_questions": ["What is an index?"], "projects": [{"name": "PrepNest"}]}


def fake_gemini(monkeypatch, status=200, items=None):
    async def post(self, url, **kwargs):
        text = json.dumps(items or [])
        return httpx.Response(
            status,
            request=httpx.Request("POST", url),
            json={"candidates": [{"content": {"parts": [{"text": text}]}}]},
        )

    monkeypatch.setattr(followups, "GEMINI_API_KEY", "test-key")
    monkeypatch.setattr(httpx.AsyncClient, "post", post)


def ask(body=BODY):
    return client.post("/questions/followups", json=body)


def test_no_key_returns_empty(monkeypatch):
    monkeypatch.setattr(followups, "GEMINI_API_KEY", "")
    assert ask().json() == {"questions": []}


def test_no_projects_returns_empty(monkeypatch):
    fake_gemini(monkeypatch)
    assert ask({**BODY, "projects": []}).json() == {"questions": []}


def test_invented_project_is_removed(monkeypatch):
    real = {"project": "PrepNest", "question_en": "How did PrepNest use an index?"}
    fake = {"project": "Made Up App", "question_en": "Tell me about it."}
    fake_gemini(monkeypatch, items=[real, fake])
    assert ask().json() == {"questions": [real]}


def test_gemini_error_returns_empty(monkeypatch):
    fake_gemini(monkeypatch, status=500)
    assert ask().json() == {"questions": []}


def test_count_above_three_is_rejected():
    assert ask({**BODY, "count": 4}).status_code == 422