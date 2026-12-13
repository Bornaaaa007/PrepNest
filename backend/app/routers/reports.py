"""GET /reports/{id}  (owner: Member 1)."""
from fastapi import APIRouter, HTTPException

from .. import config, stubs
from ..schemas import Report
from ..services import sessions

router = APIRouter(prefix="/reports", tags=["reports"])


@router.get("/{report_id}", response_model=Report)
async def get_report(report_id: str):
    """Report for the dashboard: from memory or the database. In stub mode an unknown id gets the fixed demo report."""
    report = await sessions.report_for(report_id)
    if report is not None:
        return report
    if config.MODE == "live":
        raise HTTPException(404, "No report with this id.")
    return stubs.stub_report(report_id)
