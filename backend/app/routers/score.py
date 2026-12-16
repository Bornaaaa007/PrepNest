"""POST /score: keyword scoring for bank questions."""
from functools import lru_cache

from fastapi import APIRouter
from pydantic import BaseModel, Field

from ..data import score_answer as sa
from ..schemas import KeywordRow
from ..services.scoring import keyword_row

router = APIRouter(tags=["score"])


class Answer(BaseModel):
    question_id: int | str  # a bank id (int), or an organization question id (str) that comes with `keywords`
    keywords: KeywordRow | None = None
    transcript: str = Field(max_length=10000)


class ScoreRequest(BaseModel):
    answers: list[Answer] = Field(max_length=30)


@lru_cache(maxsize=1)
def keyword_rows() -> dict:
    """Load the keywords and Bangla spellings once."""
    sa.load_aliases()
    return sa.load_keywords()


@router.post("/score")
def score_answers(body: ScoreRequest):
    """Score 0-100 for each answer. Questions without keywords are left out."""
    rows = keyword_rows()
    results = []
    for a in body.answers:
        row = rows.get(a.question_id) if isinstance(a.question_id, int) else None
        if row is None and a.keywords is not None:
            row = keyword_row(a.keywords)
        if row is None or not row["_core"]:
            continue
        r = sa.score(a.transcript, row)
        results.append({
            "question_id": a.question_id,
            "score": round(r["score"]),
            "covered": r["core_found"],
            "missed": [g[0] for g in row["_core"] if g[0] not in r["core_found"]],
            "wrong": r["negative_found"],
        })
    return {"results": results}