"""The one place an answer gets analysed: transcript, speech metrics, score, delivery score.

Each member owns one part behind the same return shape:

  * Member 3 (live when STT_URL is set): transcript + speech_metrics (speech service, wpm, fillers, pauses,
    grammar) and delivery_score + delivery_feedback (delivery.py, also uses the answer's posture)
  * Member 2: score (LLM rubric). Still the fixed stub score here.

Without STT_URL every field comes from the fixed stub data, so the session flow works anywhere.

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
from . import delivery, scoring, speech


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
    question: Optional[Question],
    language: Language,
    posture: Optional[PostureSummary],
) -> Analysis:
    """Real transcript and speech metrics when speech-to-text runs; scores are still fixed. `audio` is empty when skipped."""
    if skipped:
        return Analysis("", stubs.stub_skipped_metrics(), stubs.stub_skipped_score(), None, None)
    heard = await speech.analyse(audio, None, language.value, question=question)  # None = use the stub transcript
    if heard:
        metrics = heard["metrics"]
        d_score, d_feedback = delivery.rate(metrics, language.value, posture, heard.get("quality"))
        if metrics.word_count == 0:  # silent clip scores zero; the feedback says to check the microphone
            return Analysis(heard["transcript"], metrics, stubs.stub_skipped_score(), None, d_feedback)
        real = scoring.rubric_score(question, heard["transcript"])  # bank questions: keyword scorer
        if real is not None:
            return Analysis(heard["transcript"], metrics, real, d_score, d_feedback, stub=False)
        return Analysis(heard["transcript"], metrics, stubs.stub_score(), d_score, d_feedback)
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
    # the stored question first: the order can change during an interview (difficulty progression)
    q = Question.model_validate(row["question"]) if row.get("question") else questions[idx]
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