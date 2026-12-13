"""Real answer score for bank questions (Day 3, Member 1 wiring Member 2's keyword scorer into the session flow).

`rubric_score(question, transcript)` returns an AnswerScore (each criterion 0 to 5) or None when the question
cannot be keyword-scored (CV / GitHub / local questions, or a bank id with no keywords). None means: the caller
keeps the fixed stub score and marks the result as stub.

Mapping from the 0-100 keyword score (app/data/score_answer.py):
  content_correctness = score / 20                     (the score already loses points for wrong claims)
  completeness        = positive keyword coverage / 20 (core and support keywords found)
  relevance           = share of the required core keywords found, 1 at least when something was said
  structure           = null: STAR cannot be judged from keywords, so it is left out of the average
"""
from __future__ import annotations

from functools import lru_cache
from typing import Optional

from ..logging_setup import get_logger
from ..schemas import AnswerScore, Question, QuestionSource

log = get_logger("scoring")


@lru_cache(maxsize=1)
def _rows() -> Optional[dict]:
    try:
        from ..data import score_answer as sa

        sa.load_aliases()
        return sa.load_keywords()
    except Exception as e:  # noqa: BLE001  (missing csv etc. must never break an interview)
        log.warning("keyword scorer unavailable, using stub scores: %s", e)
        return None


def _bank_id(question: Question) -> Optional[int]:
    if question.source != QuestionSource.bank:
        return None
    raw = question.id.removeprefix("bank_")  # the frontend sends "bank_68", the ranking endpoint sends "68"
    try:
        return int(raw)
    except ValueError:
        return None


def _feedback(score: float, covered: list[str], missed: list[str], wrong: list[str]) -> str:
    parts = []
    if covered:
        parts.append("You covered: " + ", ".join(covered[:4]) + ".")
    if missed and score < 90:
        parts.append("Also mention: " + ", ".join(missed[:3]) + ".")
    if wrong:
        parts.append("Check this claim: " + ", ".join(wrong[:2]) + ".")
    if not covered:
        parts.append("The key points for this question were not mentioned.")
    return " ".join(parts)


def rubric_score(question: Optional[Question], transcript: str) -> Optional[AnswerScore]:
    if question is None or not (transcript or "").strip():
        return None
    qid = _bank_id(question)
    rows = _rows()
    if qid is None or rows is None or qid not in rows:
        return None
    from ..data import score_answer as sa

    row = rows[qid]
    try:
        r = sa.score(transcript, row)
    except Exception as e:  # noqa: BLE001
        log.warning("keyword scoring failed for q=%s: %s", qid, e)
        return None
    required = max(1, int(row["required_core"]))
    content = round(r["score"] / 20)
    completeness = round(r["positive_pct"] / 20)
    relevance = max(1, min(5, round(5 * r["core_hits"] / required)))
    overall = round((content + relevance + completeness) / 3, 1)
    missed = [g[0] for g in row["_core"] if g[0] not in r["core_found"]]
    return AnswerScore(
        content_correctness=content, relevance=relevance, completeness=completeness, structure=None,
        overall=overall, feedback=_feedback(r["score"], r["core_found"], missed, r["negative_found"]),
        better_answer=question.model_answer,
    )
