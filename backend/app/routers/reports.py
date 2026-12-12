"""GET /reports/{id}  (owner: Member 1)."""
from fastapi import APIRouter

from .. import stubs
from ..schemas import Report

router = APIRouter(prefix="/reports", tags=["reports"])


@router.get("/{report_id}", response_model=Report)
async def get_report(report_id: str):
    """Report for the dashboard. STUB: the same fixed report for any id."""
    return stubs.stub_report(report_id)
