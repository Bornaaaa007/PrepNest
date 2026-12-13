"""POST /questions/plan  (owner: Member 2)."""
from fastapi import APIRouter

from ..schemas import QuestionPlan, QuestionPlanRequest
from ..services import ranking

router = APIRouter(prefix="/questions", tags=["questions"])


@router.post("/plan", response_model=QuestionPlan)
async def plan_questions(body: QuestionPlanRequest):
    """Ranked questions from the question bank, with a reason for each."""
    return ranking.plan_questions(body.role, body.level, body.skills, body.num_questions, body.exclude_ids)