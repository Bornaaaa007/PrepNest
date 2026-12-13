"""Tests never load Whisper (it is large and needs the model download). test_speech.py switches it back on with a fake."""
import pytest

from app import config


@pytest.fixture(autouse=True)
def _no_whisper(monkeypatch):
    monkeypatch.setattr(config, "STT_ENABLED", False)
