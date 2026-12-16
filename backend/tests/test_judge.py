import asyncio
import json

from app.schemas import Language, Question
from app.services import judge, scoring

Q = Question(id="intro", text="Tell me about yourself.", type="HR", difficulty=1, source="local", reason="r")
REPLY = {"content_correctness": 4, "relevance": 5, "completeness": 3, "structure": 4, "feedback": "Clear."}


def test_reply_is_parsed_and_bad_values_rejected():
    assert judge.parse_reply(json.dumps(REPLY)).overall == 4.0
    assert judge.parse_reply(json.dumps({**REPLY, "relevance": 9})) is None


def test_intro_uses_the_llm_and_is_unscored_without_it(monkeypatch):
    off = asyncio.run(scoring.evaluate(Q, "I am a student.", Language.en))
    assert off.scored is False

    async def fake(*args):
        return judge.parse_reply(json.dumps(REPLY))

    monkeypatch.setattr(judge, "llm_score", fake)
    assert asyncio.run(scoring.evaluate(Q, "I am a student.", Language.en)).overall == 4.0
