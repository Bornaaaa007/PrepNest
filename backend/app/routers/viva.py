"""Course viva: GET /viva/courses and POST /viva/plan. The viva itself runs through /session/* (SessionStartRequest.course)."""
from fastapi import APIRouter, HTTPException

from ..schemas import VivaCourse, VivaPlan, VivaPlanRequest
from ..services import viva

router = APIRouter(prefix="/viva", tags=["viva"])


@router.get("/courses", response_model=list[VivaCourse])
async def courses():
    """The courses a student can be examined on, with their topics."""
    return viva.list_courses()


@router.post("/plan", response_model=VivaPlan)
async def plan(body: VivaPlanRequest):
    """A whole-course viva: 6, 8 or 10 questions (10, 15, 20 minutes) spread over the course's topics, easy first."""
    info = viva.course_info(body.course)
    if info is None:
        raise HTTPException(404, "Unknown course.")
    return VivaPlan(course=body.course, course_name=info[1], questions=viva.plan(body.course, viva.count_for(body.minutes), body.exclude_ids))
