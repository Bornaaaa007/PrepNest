"""The one place an answer gets analysed: transcript, speech metrics, score, delivery score.

TODAY (Day 2) every field comes from the fixed stub data, so the session flow and the database rows are
real while the AI pieces are still being built. Each member replaces one part behind the same return shape:

  * Member 3: transcript + speech_metrics + delivery (Whisper, wpm, fillers, pauses, grammar)
  * Member 2: score (LLM rubric)

Replace the body of `analyze_answer` (or call your function from it) and set `stub=False` once nothing in the
result is fixed demo data. Nothing else in the session flow has to change.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Optional

from .. import stubs
from ..schemas import (
    AnswerResponse,
    AnswerScore,
    Language,
    PostureSummary,
    Question,
    SpeechMetrics,
)
from . import speech


@dataclass
class Analysis:
    transcript: str
    speech_metrics: SpeechMetrics
    score: AnswerScore
    delivery_score: Optional[int]
    delivery_feedback: Optional[str]
    stub: bool = True


async def analyze_answer(
    audio: bytes,
    skipped: bool,
    question: Question,
    language: Language,
    posture: Optional[PostureSummary],
) -> Analysis:
    """Real transcript and speech metrics when speech-to-text runs; scores are still fixed. `audio` is empty when skipped."""
    if skipped:
        return Analysis("", stubs.stub_skipped_metrics(), stubs.stub_skipped_score(), None, None)
    heard = await speech.analyse(audio, None, language.value)  # None = use the stub transcript
    if heard:
        if heard["metrics"].word_count == 0:  # silent clip scores zero
            return Analysis(heard["transcript"], heard["metrics"], stubs.stub_skipped_score(), None, None)
        return Analysis(
            heard["transcript"], heard["metrics"], stubs.stub_score(), 82,
            "Good pace. Cut the filler words 'um' and 'like' and you will sound more confident.",
        )
    return Analysis(
        transcript=(
            "This is a stub transcript. I would use a list when the items change and a tuple "
            "when the data is fixed, for example a pair of coordinates."
        ),
        speech_metrics=stubs.stub_speech_metrics(),
        score=stubs.stub_score(),
        delivery_score=82,
        delivery_feedback="Good pace. Cut the filler words 'um' and 'like' and you will sound more confident.",
    )


def answer_from_row(row: dict, session_id: str, questions: list[Question]) -> AnswerResponse:
    """Rebuild an AnswerResponse from a session_answers row (used when a session is restored after a restart)."""
    idx = row["question_index"]
    q = questions[idx] if idx < len(questions) else Question.model_validate(row["question"])
    return AnswerResponse(
        session_id=session_id,
        question_id=q.id,
        transcript=row.get("transcript") or "",
        language=Language(row.get("language") or "en"),
        speech_metrics=SpeechMetrics.model_validate(row.get("speech_metrics") or stubs.stub_skipped_metrics().model_dump()),
        posture=PostureSummary.model_validate(row["posture"]) if row.get("posture") else None,
        score=AnswerScore.model_validate(row.get("score") or stubs.stub_skipped_score().model_dump()),
        delivery_score=row.get("delivery_score"),
        delivery_feedback=row.get("delivery_feedback"),
        done=False,
    )