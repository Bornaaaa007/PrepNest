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
from ..schemas import AnswerScore, KeywordRow, Language, Question, QuestionSource
from . import judge, ranking, viva

log = get_logger("scoring")


@lru_cache(maxsize=1)
def _rows() -> Optional[dict]:
    try:
        from ..data import score_answer as sa

        sa.load_aliases()
        rows = sa.load_keywords()
        rows.update(sa.load_keywords(viva.CSV_PATH))  # course viva questions: ids 1001 and up never clash with the bank's
        return rows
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


def keyword_row(kw: KeywordRow) -> dict:
    """A scorer row built from keywords sent with a question (same shape as a row of interview_answer_keywords.csv)."""
    from ..data import score_answer as sa

    row = kw.model_dump()
    row["_core"] = [sa._split(g, "~") for g in sa._split(kw.core_keywords, "|")]
    row["_support"] = [sa._split(g, "~") for g in sa._split(kw.support_keywords, "|")]
    row["_negative"] = sa._split(kw.negative_keywords, "|")
    return row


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
    rows = _rows()  # also loads the Bangla spellings the scorer needs
    if qid is not None and rows is not None and qid in rows:
        row, label = rows[qid], qid  # the built-in keyword file wins
    elif question.keywords is not None:
        row, label = keyword_row(question.keywords), question.id  # organization question: keywords came with it
        if not row["_core"]:
            return None
    else:
        return None
    from ..data import score_answer as sa

    try:
        r = sa.score(transcript, row)
    except Exception as e:  # noqa: BLE001
        log.warning("keyword scoring failed for q=%s: %s", label, e)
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
        better_answer=question.model_answer, missed_points=missed[:5],
    )


UNSCORED = {
    Language.en: "This answer could not be scored right now, so it is not counted in your overall score.",
    Language.bn: "এই উত্তরটি এখন মূল্যায়ন করা যায়নি, তাই এটি মোট স্কোরে ধরা হয়নি।",
}


def _bank_info(question: Question) -> tuple[bool, str]:
    """(is a soft-skill bank question, the bank's model answer and rubric)."""
    qid = _bank_id(question)
    if qid is None:
        return False, ""
    behavioral = ((_rows() or {}).get(qid) or {}).get("answer_type") == "behavioral"
    row = ranking.bank_row(str(qid)) or viva.load_rows().get(qid) or {}
    return behavioral, " ".join(filter(None, [row.get("model_answer"), row.get("rubric")]))


async def evaluate(question: Optional[Question], transcript: str, language: Language,
                   role: str = "software", level: str = "junior") -> AnswerScore:
    """Keywords for technical bank and organization questions; Gemini for everything else."""
    if question is not None:
        behavioral, guide = _bank_info(question)
        keyword = rubric_score(question, transcript)
        if keyword is not None and not behavioral:
            return keyword
        judged = await judge.llm_score(question, transcript, language, role, level, guide)
        if judged is not None:
            return judged
        if keyword is not None:  # soft-skill bank question and Gemini is down: keywords are better than nothing
            return keyword
    return AnswerScore(content_correctness=0, relevance=0, completeness=0, structure=None, overall=0,
                       feedback=UNSCORED[language], scored=False)
