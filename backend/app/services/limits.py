"""Rate limits and a per-user quota for POST /session/start (Day 4, Member 1).

Three checks run, in this order, before a session is created. Any failure answers 429 with a plain
`detail` the frontend can show, and a `Retry-After` header (seconds):

  1. per IP    RATE_LIMIT_IP_PER_10MIN   starts in the last 10 minutes from one client address
  2. per user  RATE_LIMIT_USER_PER_10MIN starts in the last 10 minutes by one user id
  3. quota     QUOTA_FREE_PER_DAY / QUOTA_PAID_PER_DAY   starts in any rolling 24 hours, by tier

Why these exist: every interview calls the speech service (Modal credit) and Gemini, and Render's free
instance is small. The numbers are a safety cap, not the business rule: the frontend's own session
balance (src/api/quota.js) is still what the student sees and buys.

How it works
* Sliding window, in memory: a deque of start times per key. Simple and fast, and one Render instance
  runs the app. With several instances each would count on its own (the limits would be looser).
* A restart forgets the memory, so the first time a real (uuid) user is seen after a restart their last
  24 hours are counted from interview_sessions.started_at. Best effort: if the database is down the
  quota just starts from zero.
* Tier: "paid" when profiles.data has tier == "paid" or an organization (data.org). Everyone else is
  "free". ASSUMPTION: nothing writes data.tier yet; whoever confirms a payment must set it. If the
  profile cannot be read, the user gets the PAID limit: a database hiccup must not lock a customer out
  on Demo Day (the burst limits still stop abuse).
* The client IP is read from X-Forwarded-For, counted from the right (TRUSTED_PROXY_HOPS entries), because
  the left side can be written by the caller. With 0 hops the socket address is used.
* The check and the count happen together with no await in between, so ten parallel requests cannot all
  pass. A start that later fails still used one slot; that is the safe side.
"""
from __future__ import annotations

import math
import time
from collections import deque
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import HTTPException, Request

from .. import config
from ..logging_setup import get_logger
from .store import is_uuid, store

log = get_logger("limits")

BURST_WINDOW = 10 * 60
DAY_WINDOW = 24 * 60 * 60
TIER_CACHE_SEC = 300

_ip: dict[str, deque] = {}
_user: dict[str, deque] = {}
_day: dict[str, deque] = {}
_seeded: set[str] = set()  # user ids whose last 24 hours were already read from the database
_tier_cache: dict[str, tuple[str, float]] = {}


def _now() -> float:
    return time.time()  # tests replace this


def reset() -> None:
    """Forget everything (tests)."""
    for d in (_ip, _user, _day, _tier_cache):
        d.clear()
    _seeded.clear()


def client_ip(request: Request) -> str:
    hops = config.TRUSTED_PROXY_HOPS
    forwarded = request.headers.get("x-forwarded-for", "")
    parts = [p.strip() for p in forwarded.split(",") if p.strip()]
    if hops > 0 and len(parts) >= hops:
        return parts[-hops]
    return request.client.host if request.client else "unknown"


def _prune(d: dict[str, deque], key: str, window: int, now: float) -> deque:
    q = d.setdefault(key, deque())
    while q and q[0] <= now - window:
        q.popleft()
    return q


def _retry_after(q: deque, window: int, now: float) -> int:
    return max(1, math.ceil(q[0] + window - now)) if q else 1


def _sweep(now: float) -> None:
    """Drop keys with no recent starts so the dicts cannot grow without end."""
    if len(_ip) + len(_user) + len(_day) < 5000:
        return
    for d, window in ((_ip, BURST_WINDOW), (_user, BURST_WINDOW), (_day, DAY_WINDOW)):
        for k in [k for k, q in d.items() if not q or q[-1] <= now - window]:
            del d[k]


def _human(seconds: int) -> str:
    if seconds < 90:
        return f"{seconds} seconds"
    if seconds < 5400:
        return f"{round(seconds / 60)} minutes"
    return f"{round(seconds / 3600)} hours"


def _too_many(detail: str, seconds: int) -> HTTPException:
    return HTTPException(429, detail, headers={"Retry-After": str(seconds)})


async def _seed_from_db(user_id: str, now: float) -> None:
    """After a restart: count this user's last 24 hours from interview_sessions (once per user per process)."""
    if user_id in _seeded or not (store.db and is_uuid(user_id)):
        return
    _seeded.add(user_id)
    since = datetime.fromtimestamp(now - DAY_WINDOW, timezone.utc).isoformat()
    try:
        rows = await store.db.select("interview_sessions", {"user_id": f"eq.{user_id}", "started_at": f"gte.{since}", "select": "started_at"})
    except Exception as e:  # noqa: BLE001 - the quota must never block an interview because the database is slow
        log.warning("could not read the last 24 hours for user %s: %s", user_id[:8], e)
        return
    q = _day.setdefault(user_id, deque())
    memory = list(q)
    stamps = []
    for r in rows:
        try:
            stamps.append(datetime.fromisoformat(str(r["started_at"]).replace("Z", "+00:00")).timestamp())
        except (KeyError, ValueError):
            continue
    q.clear()
    q.extend(sorted(stamps + memory))


async def tier_of(user_id: str) -> str:
    """'free' or 'paid' (see the module docstring for the rule and the failure behaviour)."""
    hit = _tier_cache.get(user_id)
    if hit and hit[1] > _now():
        return hit[0]
    if not (store.db and is_uuid(user_id)):
        return "free"
    try:
        rows = await store.db.select("profiles", {"id": f"eq.{user_id}", "select": "data"})
        data = (rows[0].get("data") if rows else None) or {}
        tier = "paid" if (data.get("tier") == "paid" or data.get("org")) else "free"
    except Exception as e:  # noqa: BLE001
        log.warning("could not read the plan of user %s, using the paid limit: %s", user_id[:8], e)
        return "paid"
    _tier_cache[user_id] = (tier, _now() + TIER_CACHE_SEC)
    return tier


async def check_start(request: Request, user_id: str) -> None:
    """Raise 429 if this start is not allowed; otherwise count it. Call once per POST /session/start."""
    if not config.RATE_LIMIT_ENABLED:
        return
    exempt = user_id in config.QUOTA_EXEMPT_USER_IDS
    tier = "free" if exempt else await tier_of(user_id)
    if not exempt:
        await _seed_from_db(user_id, _now())

    # ---- from here to the end there is no await: check and count are one step
    now = _now()
    _sweep(now)
    ip = client_ip(request)
    ip_q = _prune(_ip, ip, BURST_WINDOW, now)
    user_q = _prune(_user, user_id, BURST_WINDOW, now)
    day_q = _prune(_day, user_id, DAY_WINDOW, now)

    if len(ip_q) >= config.RATE_LIMIT_IP_PER_10MIN:
        secs = _retry_after(ip_q, BURST_WINDOW, now)
        log.warning("429 ip limit ip=%s user=%s", ip, user_id[:8])
        raise _too_many(f"Too many interviews were started from your network. Please wait {_human(secs)} and try again.", secs)
    if not exempt:
        if len(user_q) >= config.RATE_LIMIT_USER_PER_10MIN:
            secs = _retry_after(user_q, BURST_WINDOW, now)
            log.warning("429 burst limit user=%s", user_id[:8])
            raise _too_many(f"You started several interviews in a row. Please wait {_human(secs)} and try again.", secs)
        cap = config.QUOTA_PAID_PER_DAY if tier == "paid" else config.QUOTA_FREE_PER_DAY
        if len(day_q) >= cap:
            secs = _retry_after(day_q, DAY_WINDOW, now)
            log.warning("429 daily quota user=%s tier=%s cap=%d", user_id[:8], tier, cap)
            hint = "" if tier == "paid" else " Buy a pack or the monthly plan for more."
            raise _too_many(f"You have used your {cap} interviews for today.{hint} You can start another in {_human(secs)}.", secs)

    ip_q.append(now)
    if not exempt:
        user_q.append(now)
        day_q.append(now)
