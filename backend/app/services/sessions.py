"""The interview session state machine (Day 2, Member 1).

  start ──> ACTIVE ──answer──> ACTIVE (index + 1) ──┐
              │   <──────────────────────────────────┘   after the last answer: index == total, "awaiting finish"
              └──finish──> FINISHED   (also allowed early: the report covers the answers given so far)

Rules the handlers rely on
  * The server owns the position (`index`); the client never says which question it is answering.
  * One answer at a time per session (a lock), so a double click cannot save the same question twice.
  * An answer is rejected with 409 once all questions are answered or the session is finished.
  * `finish` is idempotent: calling it again returns the same report.
  * Every transition writes a row (when the database is configured) and one log line.
"""
from __future__ import annotations

import asyncio
import uuid
from typing import Optional

from fastapi import HTTPException

from .. import config
from ..logging_setup import get_logger
from ..schemas import (
    AnswerResponse,
    Language,
    PostureSummary,
    Question,
    Report,
    SessionStartRequest,
    SessionStartResponse,
)
from . import ranking, tts
from .analysis import analyze_answer
from .reporting import build_report
from .store import Session, now_iso, store

log = get_logger("session")
_locks: dict[str, asyncio.Lock] = {}


def _lock(session_id: str) -> asyncio.Lock:
    return _locks.setdefault(session_id, asyncio.Lock())


async def find(session_id: str) -> Optional[Session]:
    """Memory first, then the database (a restarted server rebuilds the session from its rows)."""
    sess = store.get_memory(session_id)
    if sess is None:
        sess = await store.load(session_id)
        if sess is not None:
            store.put(sess)
    return sess


_COUNT = {10: 5, 15: 7, 20: 10}


def _plan(body: SessionStartRequest) -> list[Question]:
    """No question list from the frontend: in live mode rank them here from the bank. [] = use the default list."""
    if config.MODE != "live":
        return []
    try:
        n = _COUNT.get(body.minutes or 15, 7)
        return ranking.plan_questions(body.role, body.level, body.skills, n).questions
    except Exception as e:  # noqa: BLE001
        log.warning("server-side question ranking failed, using the default list: %s", e)
        return []


async def start(body: SessionStartRequest, default_questions: list[Question]) -> SessionStartResponse:
    questions = body.questions or _plan(body) or default_questions
    sess = Session(
        id=str(uuid.uuid4()), user_id=body.user_id, role=body.role, level=body.level, language=body.language,
        questions=questions, minutes=body.minutes, mode=body.mode, subtitles=body.subtitles,
        use_github_questions=body.use_github_questions, skill_profile={"skills": body.skills},
    )
    store.put(sess)
    await store.save_started(sess)
    log.info(
        "start id=%s user=%s role=%s level=%s lang=%s minutes=%s questions=%d (%s) saved_to_db=%s",
        sess.id[:8], sess.user_id[:8], sess.role.value, sess.level.value, sess.language.value, body.minutes,
        sess.total, "from frontend" if body.questions else ("ranked here" if questions is not default_questions else "fixed stub list"), sess.persisted,
    )
    for n, q in enumerate(questions, 1):
        log.info("  Q%-2d %-14s source=%-7s %s", n, q.id, q.source.value, q.text[:70])
    tts.prefetch(questions, sess.language)  # interviewer voice for every question, cached by the speech service
    return SessionStartResponse(
        session_id=sess.id, total_questions=sess.total, question=questions[0],
        audio_url=tts.audio_url(questions[0], sess.language),
    )


async def answer(
    sess: Session, audio: bytes, skipped: bool, language: Language, posture: Optional[PostureSummary]
) -> AnswerResponse:
    async with _lock(sess.id):
        if sess.status != "active":
            raise HTTPException(409, "This interview is already finished.")
        if sess.index >= sess.total:
            raise HTTPException(409, "This interview already has all its answers: call /finish.")
        index = sess.index
        question = sess.questions[index]
        result = await analyze_answer(audio, skipped, question, language, posture)
        nxt = sess.questions[index + 1] if index + 1 < sess.total else None
        resp = AnswerResponse(
            session_id=sess.id, question_id=question.id, transcript=result.transcript, language=language,
            speech_metrics=result.speech_metrics, posture=posture, score=result.score,
            delivery_score=result.delivery_score, delivery_feedback=result.delivery_feedback,
            done=nxt is None, next_question=nxt, next_audio_url=tts.audio_url(nxt, sess.language),
        )
        sess.answers.append(resp)
        sess.index = index + 1
        sess.stub = sess.stub and result.stub
        await store.save_answer(sess, index, resp, question)
        log.info(
            "answer id=%s %d/%d q=%s %s score=%s -> %s", sess.id[:8], index + 1, sess.total, question.id,
            "SKIPPED" if skipped else f"audio={len(audio)}B", resp.score.overall, "done=true" if resp.done else f"next={nxt.id}",
        )
        return resp


async def finish(sess: Session) -> Report:
    async with _lock(sess.id):
        if sess.report is not None:
            log.info("finish id=%s already finished: returning the saved report", sess.id[:8])
            return sess.report
        sess.status = "finished"
        sess.finished_at = now_iso()
        progress = await store.recent_scores(sess.user_id, exclude=sess.id)
        report = build_report(sess, progress)
        sess.report = report
        await store.save_finished(sess, report)
        log.info(
            "finish id=%s answered=%d/%d overall=%d %s", sess.id[:8], len(sess.answers), sess.total, report.overall,
            "(complete)" if len(sess.answers) >= sess.total else "(ended early)",
        )
        return report


async def report_for(report_id: str) -> Optional[Report]:
    """A finished report from memory or the database; None if there is none."""
    sess = store.get_memory(report_id)
    if sess is not None and sess.report is not None:
        return sess.report
    return await store.load_report(report_id)
