"""Grammar score for English answers with the LanguageTool public API (free, no key, no Java).

    await check("He go to school and they was happy.", "en")
    -> GrammarResult(errors=2, per_100_words=25.0, score=0, tip='"they was" -> "they were": ...')

Speech transcripts have no reliable punctuation or capital letters, so only real grammar problems count
(categories below); spelling (tech terms like "FastAPI" are not in the dictionary), casing, punctuation
and style are ignored. Filler words are removed first, since "um I would" is a delivery issue, not grammar.

Bangla is not supported by LanguageTool, so Bangla answers get no grammar score (null in the contract).
The public API allows about 20 requests a minute per IP; any failure or timeout returns None, and the
answer is saved without a grammar score.

score = 100 - 6 points per error per 100 words (the same weight the report uses for fillers), 0 to 100.
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Optional

import httpx

from .. import config
from ..logging_setup import get_logger
from .fillers import EN_FILLERS

log = get_logger("grammar")

COUNTED = {"GRAMMAR", "CONFUSED_WORDS", "COLLOCATIONS", "SEMANTICS", "NONSTANDARD_PHRASES"}
IGNORED_CATEGORIES = "TYPOS,CASING,PUNCTUATION,TYPOGRAPHY,STYLE,REDUNDANCY,MISC"
POINTS_PER_ERROR_RATE = 6
MIN_WORDS = 5  # shorter answers have too little text to judge
MAX_CHARS = 6000  # the public API takes up to 20 KB; a 2-minute answer is about 1,500 characters

_FILLER_RE = re.compile(
    r"\b(" + "|".join(sorted((re.escape(s) for forms in EN_FILLERS.values() for s in forms), key=len, reverse=True))
    + r")\b[,.]?\s*",
    re.IGNORECASE,
)


@dataclass
class GrammarResult:
    errors: int
    per_100_words: float
    score: int
    tip: Optional[str]


def strip_fillers(text: str) -> str:
    return re.sub(r"\s+", " ", _FILLER_RE.sub("", text)).strip()


def score_from(matches: list[dict], text: str) -> GrammarResult:
    words = max(1, len(text.split()))
    counted = [m for m in matches if (m.get("rule", {}).get("category", {}).get("id") or "") in COUNTED]
    per_100 = round(len(counted) / words * 100, 1)
    score = max(0, min(100, round(100 - POINTS_PER_ERROR_RATE * per_100)))
    return GrammarResult(len(counted), per_100, score, _tip(counted[0], text) if counted else None)


def _tip(m: dict, text: str) -> str:
    bad = text[m.get("offset", 0): m.get("offset", 0) + m.get("length", 0)].strip()
    fix = (m.get("replacements") or [{}])[0].get("value")
    msg = (m.get("shortMessage") or m.get("message") or "").strip().rstrip(".")
    if bad and fix:
        return f'Say "{fix}" instead of "{bad}"' + (f" ({msg})." if msg else ".")
    return f"{msg}." if msg else "Check subject and verb agreement in your sentences."


_client: Optional[httpx.AsyncClient] = None


def _http() -> httpx.AsyncClient:
    global _client
    if _client is None:
        _client = httpx.AsyncClient(timeout=config.GRAMMAR_TIMEOUT_SEC)
    return _client


async def check(text: str, language: str) -> Optional[GrammarResult]:
    """None = no grammar score (Bangla, too short, switched off, or the API failed)."""
    if language != "en" or not config.LANGUAGETOOL_URL:
        return None
    clean = strip_fillers(text)[:MAX_CHARS]
    if len(clean.split()) < MIN_WORDS:
        return None
    try:
        r = await _http().post(config.LANGUAGETOOL_URL, data={
            "text": clean, "language": "en-US", "disabledCategories": IGNORED_CATEGORIES,
        })
        r.raise_for_status()
        result = score_from(r.json().get("matches") or [], clean)
    except (httpx.HTTPError, ValueError) as e:
        log.warning("LanguageTool failed (%s): no grammar score for this answer", type(e).__name__)
        return None
    log.info("grammar %d errors / %d words -> %d", result.errors, len(clean.split()), result.score)
    return result
