"""Where interview sessions live (Day 2, Member 1).

Two layers:
* MEMORY: a dict of open sessions. Always used; it is what the request handlers read and write, so an
  interview never waits on the database.
* SUPABASE (optional): the same data written as real rows in interview_sessions, session_answers and
  session_reports (see supabase/migrations). Used when SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set.

Database writes are best effort on purpose. Demo Day rule: a slow or failing database must never break a live
interview, so a failed write is logged (with the request id) and the interview carries on from memory.
The database is also what lets a session survive a server restart (Render's free plan sleeps and restarts):
`load()` rebuilds a session from its rows when it is not in memory.
"""
from __future__ import annotations

import uuid
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Optional

import httpx

from .. import config
from ..logging_setup import get_logger
from ..schemas import AnswerResponse, Language, Level, Mode, Question, Report, Role

log = get_logger("store")


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def is_uuid(value: str) -> bool:
    try:
        uuid.UUID(str(value))
        return True
    except (ValueError, AttributeError, TypeError):
        return False


# ---------------------------------------------------------------------------
# The session object (the state machine's data)
# ---------------------------------------------------------------------------


@dataclass
class Session:
    id: str
    user_id: str
    role: Role
    level: Level
    language: Language
    questions: list[Question]
    minutes: Optional[int] = None
    mode: Mode = Mode.video
    subtitles: bool = True
    use_github_questions: bool = False
    skill_profile: dict = field(default_factory=dict)
    status: str = "active"  # active -> finished | abandoned
    index: int = 0  # position of the question waiting for an answer
    answers: list[AnswerResponse] = field(default_factory=list)
    stub: bool = True  # true while any answer used stub analysis
    started_at: str = field(default_factory=now_iso)
    finished_at: Optional[str] = None
    report: Optional[Report] = None
    persisted: bool = False  # true when the user id is a real uuid and Supabase is configured

    @property
    def total(self) -> int:
        return len(self.questions)

    @property
    def awaiting_finish(self) -> bool:
        return self.status == "active" and self.index >= self.total


# ---------------------------------------------------------------------------
# Supabase (PostgREST over httpx)
# ---------------------------------------------------------------------------


class SupabaseDB:
    """Minimal PostgREST client: just the calls the session flow needs."""

    def __init__(self, url: str, key: str):
        self.base = url.rstrip("/") + "/rest/v1"
        self.headers = {"apikey": key, "Authorization": f"Bearer {key}", "Content-Type": "application/json"}
        self._client: Optional[httpx.AsyncClient] = None

    def client(self) -> httpx.AsyncClient:
        if self._client is None:
            self._client = httpx.AsyncClient(timeout=httpx.Timeout(config.DB_TIMEOUT_SEC), headers=self.headers)
        return self._client

    async def _send(self, method: str, table: str, *, params: Optional[dict] = None, json: Any = None, prefer: Optional[str] = None):
        headers = {"Prefer": prefer} if prefer else None
        r = await self.client().request(method, f"{self.base}/{table}", params=params, json=json, headers=headers)
        if r.status_code >= 300:
            raise RuntimeError(f"{method} {table} -> {r.status_code} {r.text[:300]}")
        return r

    async def upsert(self, table: str, row: dict, conflict: str) -> None:
        await self._send("POST", table, params={"on_conflict": conflict}, json=row, prefer="resolution=merge-duplicates,return=minimal")

    async def patch(self, table: str, match: dict, values: dict) -> None:
        params = {k: f"eq.{v}" for k, v in match.items()}
        await self._send("PATCH", table, params=params, json=values, prefer="return=minimal")

    async def select(self, table: str, params: dict) -> list[dict]:
        return (await self._send("GET", table, params=params)).json()

    async def aclose(self) -> None:
        if self._client is not None:
            await self._client.aclose()
            self._client = None


def _make_db() -> Optional[SupabaseDB]:
    if config.SUPABASE_URL and config.SUPABASE_SERVICE_ROLE_KEY:
        return SupabaseDB(config.SUPABASE_URL, config.SUPABASE_SERVICE_ROLE_KEY)
    return None


# ---------------------------------------------------------------------------
# The store
# ---------------------------------------------------------------------------


class SessionStore:
    def __init__(self, db: Optional[SupabaseDB] = None):
        self.db = db
        self.sessions: dict[str, Session] = {}

    @property
    def db_enabled(self) -> bool:
        return self.db is not None

    # ---- memory

    def get_memory(self, session_id: str) -> Optional[Session]:
        return self.sessions.get(session_id)

    def put(self, sess: Session) -> None:
        self.sessions[sess.id] = sess

    # ---- database writes (best effort: never raise)

    async def _safe(self, what: str, coro) -> bool:
        try:
            await coro
            return True
        except Exception as e:  # noqa: BLE001 - a DB problem must not break the interview
            log.warning("db write failed (%s): %s", what, e)
            return False

    async def save_started(self, sess: Session) -> None:
        sess.persisted = bool(self.db) and is_uuid(sess.user_id)
        if not sess.persisted:
            why = "database not configured" if not self.db else "user id is not a uuid"
            log.info("session %s kept in memory only (%s)", sess.id[:8], why)
            return
        row = {
            "id": sess.id, "user_id": sess.user_id, "role": sess.role.value, "level": sess.level.value,
            "language": sess.language.value, "status": "active", "skill_profile": sess.skill_profile,
            "question_plan": [q.model_dump(mode="json") for q in sess.questions],
            "current_index": 0, "total_questions": sess.total, "started_at": sess.started_at,
            "mode": sess.mode.value, "subtitles": sess.subtitles, "use_github_questions": sess.use_github_questions,
        }
        ok = await self._safe("start", self.db.upsert("interview_sessions", row, "id"))
        if not ok:
            sess.persisted = False  # later writes for this session would fail on the missing parent row

    async def save_plan(self, sess: Session) -> None:
        """The question list changed during the interview (a follow-up was added): keep the stored plan in step."""
        if not sess.persisted:
            return
        await self._safe("plan", self.db.patch("interview_sessions", {"id": sess.id}, {
            "question_plan": [q.model_dump(mode="json") for q in sess.questions], "total_questions": sess.total,
        }))

    async def save_answer(self, sess: Session, index: int, resp: AnswerResponse, question: Question) -> None:
        if not sess.persisted:
            return
        row = {
            "session_id": sess.id, "user_id": sess.user_id, "question_index": index,
            "question": question.model_dump(mode="json"), "question_source": _db_source(question),
            "transcript": resp.transcript, "language": resp.language.value,
            "speech_metrics": resp.speech_metrics.model_dump(mode="json"),
            "posture": resp.posture.model_dump(mode="json") if resp.posture else None,
            "score": resp.score.model_dump(mode="json"), "delivery_score": resp.delivery_score,
            "delivery_feedback": resp.delivery_feedback,
            "better_answer": resp.score.better_answer,
        }
        await self._safe(f"answer {index}", self.db.upsert("session_answers", row, "session_id,question_index"))
        await self._safe("progress", self.db.patch("interview_sessions", {"id": sess.id}, {"current_index": sess.index}))

    async def save_finished(self, sess: Session, report: Report) -> None:
        if not sess.persisted:
            return
        await self._safe("report", self.db.upsert(
            "session_reports",
            {"session_id": sess.id, "user_id": sess.user_id, "overall": report.overall, "report": report.model_dump(mode="json")},
            "session_id",
        ))
        d = report.delivery
        await self._safe("finish", self.db.patch("interview_sessions", {"id": sess.id}, {
            "status": sess.status, "finished_at": sess.finished_at, "current_index": sess.index,
            "overall_score": report.overall, "posture_score": d.posture, "fluency_score": d.fluency,
            "wpm": d.wpm, "filler_count": d.fillers,
        }))

    # ---- database reads

    async def load(self, session_id: str) -> Optional[Session]:
        """Rebuild a session from its rows after a restart. None if unknown or the DB is off/unreachable."""
        if not self.db or not is_uuid(session_id):
            return None
        try:
            rows = await self.db.select("interview_sessions", {"id": f"eq.{session_id}", "select": "*"})
            if not rows:
                return None
            r = rows[0]
            ans = await self.db.select("session_answers", {"session_id": f"eq.{session_id}", "select": "*", "order": "question_index.asc"})
            questions = [Question.model_validate(q) for q in r["question_plan"]]
            sess = Session(
                id=r["id"], user_id=r["user_id"], role=Role(r["role"]), level=Level(r["level"]), language=Language(r["language"]),
                questions=questions, mode=Mode(r.get("mode") or "video"), subtitles=r.get("subtitles", True),
                use_github_questions=r.get("use_github_questions", False), skill_profile=r.get("skill_profile") or {},
                status=r["status"], started_at=r["started_at"], finished_at=r.get("finished_at"), persisted=True,
            )
            from .analysis import answer_from_row  # local import: analysis imports store types

            sess.answers = [answer_from_row(a, sess.id, questions) for a in ans]
            sess.index = len(sess.answers)
            log.info("session %s restored from the database (%d answers)", session_id[:8], len(sess.answers))
            return sess
        except Exception as e:  # noqa: BLE001
            log.warning("could not load session %s: %s", session_id[:8], e)
            return None

    async def load_report(self, report_id: str) -> Optional[Report]:
        if not self.db or not is_uuid(report_id):
            return None
        try:
            rows = await self.db.select("session_reports", {"session_id": f"eq.{report_id}", "select": "report"})
            return Report.model_validate(rows[0]["report"]) if rows else None
        except Exception as e:  # noqa: BLE001
            log.warning("could not load report %s: %s", report_id[:8], e)
            return None

    async def recent_scores(self, user_id: str, limit: int = 5, exclude: Optional[str] = None) -> list[int]:
        """Overall scores of this user's last finished sessions, oldest first (for the progress chart)."""
        scores: list[tuple[str, int]] = [
            (s.finished_at or "", s.report.overall) for s in self.sessions.values() if s.user_id == user_id and s.report and s.id != exclude
        ]
        if self.db and is_uuid(user_id):
            try:
                rows = await self.db.select("interview_sessions", {
                    "user_id": f"eq.{user_id}", "status": "eq.finished", "select": "id,overall_score,finished_at",
                    "order": "finished_at.desc", "limit": str(limit),
                })
                known = {s.id for s in self.sessions.values() if s.report} | {exclude}
                scores += [(r["finished_at"] or "", r["overall_score"]) for r in rows if r["overall_score"] is not None and r["id"] not in known]
            except Exception as e:  # noqa: BLE001
                log.warning("could not load progress for %s: %s", user_id[:8], e)
        scores.sort(key=lambda t: t[0])
        return [s for _, s in scores][-limit:]


def _db_source(q: Question) -> str:
    """bank, cv, github, ai or local. 'local' needs migration 20261213000000_day2_delivery_feedback.sql."""
    return q.source.value


store = SessionStore(_make_db())