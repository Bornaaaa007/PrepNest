"""PrepQuest: practice problems, ticks and the "Practice next" card (owner: Member 3). Contract: prepquest.md.

Ticks use Member 1's login check (services/auth.py, current_user_id) and store helpers
(services/prepquest_store.py: list_solved, mark_solved, unmark_solved). Any 401 or 503 from them goes
straight to the page, which then keeps ticks on the device, as the contract says.
"""
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from .. import config, stubs
from ..logging_setup import get_logger
from ..schemas import Role
from ..services import prepquest, sessions

log = get_logger("prepquest")

from ..services import prepquest_store
from ..services.auth import current_user_id

router = APIRouter(prefix="/prepquest", tags=["prepquest"])


class ProgressRequest(BaseModel):
    problem_id: str = Field(min_length=1, max_length=80)
    solved: bool = Field(True, description="true ticks, false unticks.")


async def _progress(user_id: str) -> dict:
    try:
        rows = await prepquest_store.list_solved(user_id)
    except HTTPException:
        raise
    except Exception:
        log.exception("prepquest: could not read progress")
        raise HTTPException(503, "Could not load your progress. Ticks stay on this device.")
    known = prepquest.by_id()
    solved = [
        {"problem_id": r["problem_id"], "solved_at": r.get("solved_at")} for r in rows if r.get("problem_id") in known
    ]
    return {"solved": solved, "counts": prepquest.counts(s["problem_id"] for s in solved)}


@router.get("/problems")
async def list_problems(
    difficulty: Optional[Literal["easy", "medium", "hard"]] = None,
    topic: Optional[str] = Query(None, max_length=40),
    role: Optional[Role] = None,
):
    """The practice list. All filters are optional; the page usually fetches everything once and filters itself."""
    if topic is not None and topic not in prepquest.TOPICS:
        raise HTTPException(422, f"Unknown topic. Use one of: {', '.join(prepquest.TOPICS)}.")
    problems = prepquest.filter_problems(difficulty, topic, role.value if role else None)
    return {"count": len(problems), "topics": prepquest.topics_in(prepquest.all_problems()), "problems": problems}


@router.get("/progress")
async def get_progress(user_id: str = Depends(current_user_id)):
    """The signed-in user's ticks and per-level counts."""
    return await _progress(user_id)


@router.post("/progress")
async def set_progress(body: ProgressRequest, user_id: str = Depends(current_user_id)):
    """Tick (solved=true) or untick (solved=false) one problem. Both are idempotent. Returns the new progress."""
    if body.problem_id not in prepquest.by_id():
        raise HTTPException(404, "No problem with this id.")
    try:
        if body.solved:
            await prepquest_store.mark_solved(user_id, body.problem_id)
        else:
            await prepquest_store.unmark_solved(user_id, body.problem_id)
    except HTTPException:
        raise
    except Exception:
        log.exception("prepquest: could not save a tick")
        raise HTTPException(503, "Could not save this tick. It stays on this device.")
    return await _progress(user_id)


@router.get("/recommend")
async def recommend(report_id: str = Query(..., min_length=1, max_length=80)):
    """Up to 5 problems for the "Practice next" card, picked from the report's weak answers."""
    report = await sessions.report_for(report_id)
    if report is None:
        if config.MODE == "live":
            raise HTTPException(404, "No report with this id.")
        report = stubs.stub_report(report_id)
    return prepquest.recommend(report)
