"""Tests never call the network: the speech service and LanguageTool are off unless a test fakes them
(test_speech.py, test_grammar.py and test_delivery.py swap in an httpx.MockTransport)."""
import pytest

from app import config
from app.services import limits, stt


@pytest.fixture(autouse=True)
def _no_network(monkeypatch):
    monkeypatch.setattr(config, "STT_ENABLED", False)
    monkeypatch.setattr(config, "JUDGE_ENABLED", False)  # never call Gemini from tests
    monkeypatch.setattr(config, "STT_URL", "")
    monkeypatch.setattr(config, "LANGUAGETOOL_URL", "")
    monkeypatch.setattr(stt, "_client", None)
    # Rate limits are off in tests (a few hundred sessions start from one address); test_limits.py turns them on.
    monkeypatch.setattr(config, "RATE_LIMIT_ENABLED", False)
    limits.reset()
