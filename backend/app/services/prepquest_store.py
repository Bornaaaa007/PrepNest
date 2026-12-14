"""PrepQuest ticks: one row in prepquest_progress = "solved"; unticking deletes the row.

Unlike interview writes these never fail silently: if Supabase fails the helper raises HTTPException(503), so the
endpoint answers 503 and the page keeps the tick on the device. Checking that problem_id exists in the CSV is the
endpoint's job, not this module's.
"""
from typing import Any, Optional

import httpx
from fastapi import HTTPException

from .. import config
from ..logging_setup import get_logger

log = get_logger("prepquest")
TABLE = "prepquest_progress"
_transport: Optional[httpx.AsyncBaseTransport] = None  # tests swap in an httpx.MockTransport


def _unavailable(e: Exception) -> HTTPException:
    log.warning("prepquest progress call failed: %s", e)
    return HTTPException(503, "Could not save progress. Your tick stays on this device.")


async def _send(method: str, *, params: dict, json: Any = None, prefer: Optional[str] = None) -> httpx.Response:
    if not (config.SUPABASE_URL and config.SUPABASE_SERVICE_ROLE_KEY):
        raise HTTPException(503, "Progress needs Supabase.")
    key = config.SUPABASE_SERVICE_ROLE_KEY
    headers = {"apikey": key, "Authorization": f"Bearer {key}", "Content-Type": "application/json"}
    if prefer:
        headers["Prefer"] = prefer
    try:
        async with httpx.AsyncClient(timeout=config.DB_TIMEOUT_SEC, transport=_transport) as client:
            r = await client.request(
                method, f"{config.SUPABASE_URL.rstrip('/')}/rest/v1/{TABLE}", params=params, json=json, headers=headers
            )
    except httpx.HTTPError as e:
        raise _unavailable(e) from e
    if r.status_code >= 300:
        raise _unavailable(RuntimeError(f"{method} {TABLE} -> {r.status_code} {r.text[:200]}"))
    return r


async def list_solved(user_id: str) -> list[dict]:
    """[{"problem_id": "lc-two-sum", "solved_at": "..."}], newest first."""
    r = await _send(
        "GET", params={"user_id": f"eq.{user_id}", "select": "problem_id,solved_at", "order": "solved_at.desc"}
    )
    return r.json()


async def mark_solved(user_id: str, problem_id: str) -> None:
    """Idempotent: ticking twice is fine."""
    await _send(
        "POST", params={"on_conflict": "user_id,problem_id"}, json={"user_id": user_id, "problem_id": problem_id},
        prefer="resolution=ignore-duplicates,return=minimal",
    )


async def unmark_solved(user_id: str, problem_id: str) -> None:
    """Idempotent: unticking something not ticked is fine."""
    await _send(
        "DELETE", params={"user_id": f"eq.{user_id}", "problem_id": f"eq.{problem_id}"}, prefer="return=minimal"
    )
