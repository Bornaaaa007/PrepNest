"""POST /session/start, POST /session/{id}/answer, POST /session/{id}/finish  (owners: Members 1, 3, 2).

The state machine lives in services/sessions.py, the storage in services/store.py, and the analysis of an
answer (transcript, metrics, score) in services/analysis.py. This file only validates input and maps errors.
"""
import json
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, Request, UploadFile
from pydantic import ValidationError

from .. import config, stubs
from ..services.paid import require_pass
from ..logging_setup import get_logger
from ..schemas import (
    AnswerResponse,
    Language,
    PostureSummary,
    Report,
    SessionStartRequest,
    SessionStartResponse,
)
from ..services import limits, sessions
from ..services.auth import current_user_id
from ..services.store import is_uuid, store
from ..services.analysis import analyze_answer

router = APIRouter(prefix="/session", tags=["session"])
log = get_logger("session")

UNKNOWN = "Unknown session. It may have expired: please start a new interview."


def _stub_fallback_allowed() -> bool:
    """Only in stub mode may an unknown session id be answered with fixed demo data. Live mode returns 404."""
    return config.MODE != "live"


@router.post("/start", response_model=SessionStartResponse)
async def start_session(
    body: SessionStartRequest,
    request: Request,
    _: None = Depends(require_pass),
    authorization: Optional[str] = Header(None),
):
    """Create a session, save it (database rows when configured) and return the first question.

    The question list comes from the frontend (`questions`); without it the fixed stub questions are used.
    audio_url / next_audio_url: the interviewer voice (MP3 from the speech service, cached per question). null when
    the speech service is not configured: then use the browser's speechSynthesis, which is also the fallback if the
    audio fails to load.

    Rate limits and the per-user quota run first (services/limits.py): 429 with a readable `detail` and a
    `Retry-After` header when a limit is hit.
    """
    body.user_id = await _caller_id(body.user_id, authorization)
    await limits.check_start(request, body.user_id)
    return await sessions.start(body, stubs.STUB_QUESTIONS)


async def _caller_id(claimed: str, authorization: Optional[str]) -> str:
    """The user id to save the session and count the quota under.

    A signed-in caller always gets the id from their login token, whatever `user_id` the body says. Without a token,
    a real account id (a uuid, which is what gets saved to the database) is refused, so nobody can write sessions
    into another person's history or use someone else's quota. Guest / demo ids (not uuids) are never saved and stay
    as sent.
    """
    token = (authorization or "").split(" ", 1)[1].strip() if (authorization or "").lower().startswith("bearer ") else ""
    if token and config.SUPABASE_URL and config.SUPABASE_SERVICE_ROLE_KEY:
        return await current_user_id(authorization)
    if store.db and is_uuid(claimed):
        raise HTTPException(401, "Sign in again to start an interview.")
    return claimed


@router.post("/{session_id}/answer", response_model=AnswerResponse)
async def submit_answer(
    session_id: str,
    audio: Optional[UploadFile] = File(None, description="Recorded answer (webm, ogg, wav or mp3), up to 10 MB. Required unless skipped=true."),
    skipped: bool = Form(False, description="true = no audio for this question (skipped, or the microphone was off). The server still moves on."),
    posture: Optional[str] = Form(None, description="JSON string of PostureSummary for this answer."),
    language: Language = Form(Language.en),
    question_index: int = Form(
        0,
        description="Ignored for sessions started with /session/start (the server tracks the position itself). "
        "Only used for an unknown session id in stub mode, where the fixed 5 stub questions are served.",
    ),
):
    """Save one answer and return its analysis plus the next question. The analysis is still stub data (Days 2-3)."""
    if skipped:
        data = b""
    else:
        if audio is None:
            raise HTTPException(422, "audio is required unless skipped=true.")
        data = await audio.read()
        if not data:
            raise HTTPException(400, "The audio clip is empty.")
        if len(data) > config.MAX_AUDIO_BYTES:
            raise HTTPException(413, "The audio clip is larger than 10 MB.")

    summary: PostureSummary | None = None
    if posture:
        try:
            summary = PostureSummary.model_validate(json.loads(posture))
        except (json.JSONDecodeError, ValidationError):
            raise HTTPException(422, "posture must be a JSON object like {\"upright_pct\": 80}.")

    sess = await sessions.find(session_id)
    if sess is None:
        if not _stub_fallback_allowed():
            raise HTTPException(404, UNKNOWN)
        log.info("answer id=%s UNKNOWN SESSION -> fixed stub questions, index=%s", session_id[:8], question_index)
        resp = stubs.stub_answer(session_id, question_index, language, summary, skipped=skipped)
        result = await analyze_answer(data, skipped, None, language, summary)
        return resp.model_copy(update={
            "transcript": result.transcript, "speech_metrics": result.speech_metrics, "score": result.score,
            "delivery_score": result.delivery_score, "delivery_feedback": result.delivery_feedback,
        })
    return await sessions.answer(sess, data, skipped, language, summary)


@router.post("/{session_id}/finish", response_model=Report)
async def finish_session(session_id: str):
    """Close the session and return the full report (built from the stored answers; calling it twice returns the same report)."""
    sess = await sessions.find(session_id)
    if sess is None:
        if not _stub_fallback_allowed():
            raise HTTPException(404, UNKNOWN)
        log.info("finish id=%s UNKNOWN SESSION -> fixed demo report", session_id[:8])
        return stubs.stub_report(session_id)
    return await sessions.finish(sess)