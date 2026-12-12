"""POST /questions/plan  (owner: Member 2)."""
from fastapi import APIRouter

from .. import stubs
from ..schemas import QuestionPlan, QuestionPlanRequest

router = APIRouter(prefix="/questions", tags=["questions"])


@router.post("/plan", response_model=QuestionPlan)
async def plan_questions(body: QuestionPlanRequest):
    """Ranked question list with a reason for each. STUB: fixed Developer questions for any input."""
    return stubs.stub_question_plan(body.role, body.level, body.num_questions)
