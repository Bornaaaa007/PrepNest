"""Who is calling: turns a Supabase access token into the user's id (= profiles.id = auth.uid()).

Use as a FastAPI dependency:  user_id: str = Depends(current_user_id)
Errors use the API's one error format (logging_setup.install): 401 no/expired token, 503 Supabase not configured
or not reachable.
"""
import time
from typing import Optional

import httpx
from fastapi import Header, HTTPException

from .. import config

_cache: dict[str, tuple[str, float]] = {}  # token -> (user id, expires at)
CACHE_SEC = 300
_transport: Optional[httpx.AsyncBaseTransport] = None  # tests swap in an httpx.MockTransport


async def current_user_id(authorization: Optional[str] = Header(None)) -> str:
    if not (config.SUPABASE_URL and config.SUPABASE_SERVICE_ROLE_KEY):
        raise HTTPException(503, "Progress needs Supabase.")
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(401, "Sign in to save progress.")
    token = authorization.split(" ", 1)[1].strip()
    if not token:
        raise HTTPException(401, "Sign in to save progress.")
    hit = _cache.get(token)
    if hit and hit[1] > time.time():
        return hit[0]
    try:
        async with httpx.AsyncClient(timeout=config.DB_TIMEOUT_SEC, transport=_transport) as client:
            r = await client.get(
                f"{config.SUPABASE_URL.rstrip('/')}/auth/v1/user",
                headers={"apikey": config.SUPABASE_SERVICE_ROLE_KEY, "Authorization": f"Bearer {token}"},
            )
    except httpx.HTTPError as e:
        raise HTTPException(503, "Could not check your login. Try again.") from e
    if r.status_code in (400, 401, 403):
        raise HTTPException(401, "Login expired. Sign in again.")
    if r.status_code >= 300:
        raise HTTPException(503, "Could not check your login. Try again.")
    uid = r.json().get("id")
    if not uid:
        raise HTTPException(401, "Login expired. Sign in again.")
    if len(_cache) > 1000:  # keep the cache small
        now = time.time()
        for k in [k for k, v in _cache.items() if v[1] <= now]:
            del _cache[k]
    _cache[token] = (uid, time.time() + CACHE_SEC)
    return uid
