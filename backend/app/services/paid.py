"""Blocks interview sessions that were not paid for. Turn on with REQUIRE_PASS=true."""
import os
from typing import Optional

import httpx
from fastapi import Header, HTTPException

from .. import config
from .auth import current_user_id


async def require_pass(authorization: Optional[str] = Header(None)) -> None:
    if os.getenv("REQUIRE_PASS", "").lower() != "true":
        return
    uid = await current_user_id(authorization)
    key = config.SUPABASE_SERVICE_ROLE_KEY
    async with httpx.AsyncClient(timeout=config.DB_TIMEOUT_SEC) as client:
        r = await client.post(f"{config.SUPABASE_URL.rstrip('/')}/rest/v1/rpc/has_pass",
                              json={"p_user": uid}, headers={"apikey": key, "Authorization": f"Bearer {key}"})
    if r.status_code != 200 or r.json() is not True:
        raise HTTPException(402, "Buy an interview pack to continue.")
