"""POST /session/start, POST /session/{id}/answer, POST /session/{id}/finish  (owners: Members 1, 3, 2)."""
import json
import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from pydantic import ValidationError

from .. import config, stubs
from ..services import speech
from ..schemas import (
    AnswerResponse,
    Language,
    PostureSummary,
    Report,
    SessionStartRequest,
    SessionStartResponse,
)

router = APIRouter(prefix="/session", tags=["session"])


def log(*parts) -> None:
    """Console report: every session step prints one line starting with [session], so you can follow it in the uvicorn terminal."""
    print("[session]", *parts, flush=True)


@router.post("/start", response_model=SessionStartResponse)
async def start_session(body: SessionStartRequest):
    """Create a session and return the first question. STUB: fixed questions, nothing is stored yet.

    audio_url is null until the interviewer voice is built (Day 3). The frontend then falls back to
    the browser's speechSynthesis, which is also the permanent fallback.
    """
    questions = body.questions or stubs.STUB_QUESTIONS
    session_id = str(uuid.uuid4())
    stubs.SESSIONS[session_id] = {
        "questions": questions,
        "index": 0,
        "answered": 0,
        "results": {},  # question index -> the AnswerResponse that was returned, used to build the report
        "created_at": datetime.now(timezone.utc).isoformat(),
        "user_id": body.user_id,
        "role": body.role,
        "level": body.level,
        "language": body.language,
        "minutes": body.minutes,
    }
    log(
        f"start  id={session_id[:8]} minutes={body.minutes} questions={len(questions)} "
        f"({'from frontend' if body.questions else 'fixed stub list'})"
    )
    for n, q in enumerate(questions, 1):
        log(f"  Q{n:<2} {q.id:<14} source={q.source.value:<7} {q.text[:70]}")
    return SessionStartResponse(
        session_id=session_id,
        total_questions=len(questions),
        question=questions[0],
        audio_url=None,
    )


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
        "Only used for an unknown session id, where the fixed 5 stub questions are served.",
    ),
):
    """Transcript, speech metrics and answer score for one spoken answer. STUB: fixed result."""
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

    heard = None if skipped else await speech.analyse(data, audio.filename, language.value)  # real transcript, or None = stub
    sess = stubs.SESSIONS.get(session_id)
    if sess is None:  # unknown id (never started, or the server restarted): old behaviour, fixed stub questions
        log(f"answer id={session_id[:8]} UNKNOWN SESSION -> fixed stub questions, index={question_index}")
        return stubs.stub_answer(session_id, question_index, language, summary, skipped=skipped, speech=heard)

    index = sess["index"]
    total = len(sess["questions"])
    if index >= total:
        raise HTTPException(409, "This interview already has all its answers: call /finish.")
    resp = stubs.stub_answer(session_id, index, language, summary, sess["questions"], skipped, heard)
    sess["index"] = index + 1
    sess["answered"] += 1
    sess["results"][index] = resp
    log(
        f"answer id={session_id[:8]} {index + 1}/{total} q={resp.question_id} "
        f"{'SKIPPED' if skipped else f'audio={len(data)}B'} -> "
        + ("done=true" if resp.done else f"next={resp.next_question.id}")
    )
    return resp


@router.post("/{session_id}/finish", response_model=Report)
async def finish_session(session_id: str):
    """Close the session and return the full report. STUB: fixed report with report_id = session_id."""
    sess = stubs.SESSIONS.get(session_id)
    if sess:
        log(
            f"finish id={session_id[:8]} answered={sess['answered']}/{len(sess['questions'])} "
            + ("(complete)" if sess["answered"] >= len(sess["questions"]) else "(ended early)")
        )
    else:
        log(f"finish id={session_id[:8]} UNKNOWN SESSION -> fixed demo report")
    return stubs.stub_report(session_id)
