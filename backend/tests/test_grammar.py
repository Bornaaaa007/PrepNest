"""Grammar score from LanguageTool (faked with httpx.MockTransport; the public API is never called in tests)."""
import asyncio

import httpx

from app import config
from app.services import grammar

TEXT = "Um so I has a idea and they was happy with the result of the project"


def match(offset, length, category, fix, msg="Possible agreement error."):
    return {"offset": offset, "length": length, "message": msg, "shortMessage": "",
            "replacements": [{"value": fix}], "rule": {"id": "X", "category": {"id": category}}}


def fake_api(monkeypatch, handler):
    monkeypatch.setattr(config, "LANGUAGETOOL_URL", "https://api.languagetool.org/v2/check")
    monkeypatch.setattr(grammar, "_client", httpx.AsyncClient(transport=httpx.MockTransport(handler)))


def test_fillers_are_removed_before_the_check():
    assert grammar.strip_fillers("Um, so I uh think, you know, it works") == "so I think, it works"


def test_only_grammar_categories_count():
    text = "I has a idea about FastAPI"
    m = [match(2, 3, "GRAMMAR", "have"), match(6, 6, "GRAMMAR", "an idea"), match(19, 7, "TYPOS", "Fast API"),
         match(0, 1, "CASING", "I")]
    r = grammar.score_from(m, text)
    assert r.errors == 2 and r.per_100_words == 33.3 and r.score == 0
    assert r.tip == 'Say "have" instead of "has" (Possible agreement error).'


def test_clean_answer_scores_100():
    r = grammar.score_from([], "I would use a list when the items change")
    assert r.errors == 0 and r.score == 100 and r.tip is None


def test_one_error_in_a_long_answer_costs_little():
    r = grammar.score_from([match(0, 2, "GRAMMAR", "x")], " ".join(["word"] * 50))
    assert r.per_100_words == 2.0 and r.score == 88


def test_check_calls_the_api_without_fillers(monkeypatch):
    seen = {}

    def handler(request):
        seen["body"] = request.read().decode()
        return httpx.Response(200, json={"matches": [match(7, 3, "GRAMMAR", "have")]})

    fake_api(monkeypatch, handler)
    r = asyncio.run(grammar.check(TEXT, "en"))
    assert r.errors == 1 and r.score == 60  # 1 error in 15 words = 6.7 per 100
    assert "text=so+I+has" in seen["body"] and "language=en-US" in seen["body"]


def test_no_score_for_bangla_short_answers_or_failures(monkeypatch):
    fake_api(monkeypatch, lambda request: httpx.Response(429, json={}))
    assert asyncio.run(grammar.check("আমি React ব্যবহার করি এবং আমার ভালো লাগে", "bn")) is None
    assert asyncio.run(grammar.check("Um yes I do", "en")) is None
    assert asyncio.run(grammar.check(TEXT, "en")) is None  # HTTP 429
    fake_api(monkeypatch, lambda request: (_ for _ in ()).throw(httpx.ConnectTimeout("slow")))
    assert asyncio.run(grammar.check(TEXT, "en")) is None
    monkeypatch.setattr(config, "LANGUAGETOOL_URL", "")
    assert asyncio.run(grammar.check(TEXT, "en")) is None
