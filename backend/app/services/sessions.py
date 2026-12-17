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
    QuestionSource,
    Report,
    SessionStartRequest,
    SessionStartResponse,
)
from . import followup, ranking, tts, viva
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


def _enrich(questions: list[Question]) -> list[Question]:
    """The frontend sends bank questions with a fixed difficulty of 2 and no skill. Fill in the real ones from the bank."""
    out = []
    for q in questions:
        row = ranking.bank_row(q.id) if q.source == QuestionSource.bank else None
        if row is not None:
            q = q.model_copy(update={"difficulty": int(row["difficulty"]), "skill": q.skill or ranking.row_skills(row)[0]})
        out.append(q)
    return out


def _adapt_next(sess: Session, index: int, question: Question, overall: float) -> None:
    """Difficulty progression: after a bank question, choose the next bank question by how the answer went.

    Good answer (overall >= 3.5): the next one is harder. Weak (< 2): easier. Otherwise the same level. Only the
    bank questions that are still waiting are reordered among their own slots, so the total, the GitHub / CV / outro
    questions and their places never change, and every question is still asked exactly once. The frontend follows
    `next_question.id`, so it asks the swapped question next.
    """
    nxt = index + 1
    row = ranking.bank_row(question.id)
    if row is None or nxt >= sess.total:
        return
    waiting = []
    for pos in range(nxt, sess.total):
        r = ranking.bank_row(sess.questions[pos].id) if sess.questions[pos].source == QuestionSource.bank else None
        if r is not None:
            waiting.append((pos, int(r["difficulty"])))
    if not waiting or waiting[0][0] != nxt:  # the next slot is not a bank question: leave the order alone
        return
    target, sentence = ranking.next_target(int(row["difficulty"]), overall)
    best = ranking.pick_next(waiting, target)
    qs = sess.questions
    qs[nxt], qs[best] = qs[best], qs[nxt]
    qs[nxt] = qs[nxt].model_copy(update={"reason": ranking.with_stage(qs[nxt].reason, sentence)})
    log.info(
        "adapt id=%s answered q=%s difficulty=%s overall=%.1f -> target %d, next q=%s difficulty=%d%s",
        sess.id[:8], question.id, row["difficulty"], overall, target, qs[nxt].id, qs[nxt].difficulty,
        "" if best == nxt else f" (moved up from slot {best + 1})",
    )


async def start(body: SessionStartRequest, default_questions: list[Question]) -> SessionStartResponse:
    if body.course is not None and viva.course_info(body.course) is None:
        raise HTTPException(422, "Unknown course.")
    if body.course is not None:
        if body.questions:
            questions = [viva.enrich(q) for q in body.questions]
        else:
            questions = viva.plan(body.course, viva.count_for(body.minutes))
    else:
        questions = _enrich(body.questions) if body.questions else (_plan(body) or default_questions)
    sess = Session(
        id=str(uuid.uuid4()), user_id=body.user_id, role=body.role, level=body.level, language=body.language,
        questions=questions, minutes=body.minutes, mode=body.mode, subtitles=body.subtitles,
        use_github_questions=body.use_github_questions, skill_profile={"skills": body.skills, **({"course": body.course} if body.course else {})},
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
        result = await analyze_answer(
            audio, skipped, question, language, posture, role=sess.role.value, level=sess.level.value
        )
        is_viva = viva.is_viva(sess)  # a viva is a fixed whole-course list: no difficulty steering, no follow-ups
        if not is_viva and not skipped and not result.stub and result.score.scored:  # only a real score steers the next question, never the fixed stub score
            _adapt_next(sess, index, question, result.score.overall)
        if not skipped and not is_viva:  # a follow-up needs a real transcript to build on (checked in followup.should_ask)
            extra = await followup.maybe_followup(sess, question, result.transcript)
            if extra is not None:
                sess.questions.insert(index + 1, extra)  # asked next; the planned questions move down one place
                await store.save_plan(sess)
                log.info("followup id=%s after q=%s -> %s: %s", sess.id[:8], question.id, extra.id, extra.text[:70])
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