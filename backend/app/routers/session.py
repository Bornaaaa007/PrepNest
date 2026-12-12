"""POST /session/start, POST /session/{id}/answer, POST /session/{id}/finish  (owners: Members 1, 3, 2)."""
import json
import uuid
from typing import Optional

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from pydantic import ValidationError

from .. import config, stubs
from ..schemas import (
    AnswerResponse,
    Language,
    PostureSummary,
    Report,
    SessionStartRequest,
    SessionStartResponse,
)

router = APIRouter(prefix="/session", tags=["session"])


@router.post("/start", response_model=SessionStartResponse)
async def start_session(body: SessionStartRequest):
    """Create a session and return the first question. STUB: fixed questions, nothing is stored yet.

    audio_url is null until the interviewer voice is built (Day 3). The frontend then falls back to
    the browser's speechSynthesis, which is also the permanent fallback.
    """
    return SessionStartResponse(
        session_id=str(uuid.uuid4()),
        total_questions=len(stubs.STUB_QUESTIONS),
        question=stubs.STUB_QUESTIONS[0],
        audio_url=None,
    )


@router.post("/{session_id}/answer", response_model=AnswerResponse)
async def submit_answer(
    session_id: str,
    audio: UploadFile = File(..., description="Recorded answer (webm, ogg, wav or mp3), up to 10 MB."),
    posture: Optional[str] = Form(None, description="JSON string of PostureSummary for this answer."),
    language: Language = Form(Language.en),
    question_index: int = Form(
        0,
        description="STUB ONLY: which fixed question this answer is for (0 to 4). "
        "Removed on Day 2 when the server tracks the session state itself.",
    ),
):
    """Transcript, speech metrics and answer score for one spoken answer. STUB: fixed result."""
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

    return stubs.stub_answer(session_id, question_index, language, summary)


@router.post("/{session_id}/finish", response_model=Report)
async def finish_session(session_id: str):
    """Close the session and return the full report. STUB: fixed report with report_id = session_id."""
    return stubs.stub_report(session_id)
