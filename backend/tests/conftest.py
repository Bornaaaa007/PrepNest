"""Tests never call the network: the speech service and LanguageTool are off unless a test fakes them
(test_speech.py, test_grammar.py and test_delivery.py swap in an httpx.MockTransport)."""
import pytest

from app import config
from app.services import stt


@pytest.fixture(autouse=True)
def _no_network(monkeypatch):
    monkeypatch.setattr(config, "STT_ENABLED", False)
    monkeypatch.setattr(config, "STT_URL", "")
    monkeypatch.setattr(config, "LANGUAGETOOL_URL", "")
    monkeypatch.setattr(stt, "_client", None)
