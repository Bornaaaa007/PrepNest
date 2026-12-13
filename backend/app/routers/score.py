"""POST /score: keyword scoring for bank questions."""
from functools import lru_cache

from fastapi import APIRouter
from pydantic import BaseModel, Field

from ..data import score_answer as sa

router = APIRouter(tags=["score"])


class Answer(BaseModel):
    question_id: int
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
        row = rows.get(a.question_id)
        if row is None:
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