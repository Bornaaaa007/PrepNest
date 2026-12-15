"""Builds the pre-recorded demo interview for offline demo mode (Day 4, Member 1).

    cd backend && python build_demo_session.py          # writes ../public/demo/session.json

Nothing here is invented by hand except the five spoken answers below. Each answer goes through the same
code a live answer goes through: speech metrics (speech.metrics_from), delivery score (delivery.rate),
keyword rubric (scoring.rubric_score) and the report (reporting.build_report). So the demo shows numbers
this backend really produces, but for ONE fixed interview. The report keeps stub=true, so the report page
labels it as demo data (the answers were not spoken into a microphone).

Re-run it whenever scoring, delivery or reporting changes, and commit the JSON.

Audio: the MP3s cannot be made without the speech service. After this script, run once with the speech
service up (see speech-service/precache_tts.py):

    python speech-service/precache_tts.py https://<workspace>--prepnest-stt.modal.run --role Developer --save-dir public/demo/audio

The demo looks questions up in public/demo/audio/manifest.json by their text. Without it the browser voice
speaks the questions (works offline too, but sounds different).
"""
from __future__ import annotations

import json
from pathlib import Path

from app.schemas import AnswerResponse, Language, Level, PostureSummary, Question, Role
from app.services import delivery, reporting, scoring, speech
from app.services.store import Session

OUT = Path(__file__).resolve().parents[1] / "public" / "demo" / "session.json"
BANK = Path(__file__).resolve().parent / "app" / "data" / "interview_bank_questions.csv"

# (bank id, spoken answer, seconds of silence to insert after word N or None, posture)
ANSWERS = [
    (2, "Hi, I am a final year computer science student and I like building web applications. "
        "I built a small interview practice project with React and a Python backend, and I enjoyed making the pages fast and easy to use. "
        "I am interested in this role because I want to work with a team, learn from experienced developers and own real features.",
     None, (86, 72, 2)),
    (10, "Big O notation describes how the running time of an algorithm grows with the input size, so it gives an upper bound on the growth rate. "
         "For binary search the worst case is O of log n, because each step halves the sorted array. "
         "So a million items need about twenty comparisons, which is much better than a linear scan.",
     (22, 2.6), (84, 70, 3)),
    (14, "An array keeps its items in contiguous memory, so you can use the index for random access in constant time. "
         "A linked list is made of nodes and each node has a pointer to the next one, so reaching the tenth item means walking from the head. "
         "I would use an array when I read by position a lot, and a linked list when I insert and delete in the middle often.",
     None, (80, 66, 4)),
    (15, "So, um, a stack is last in first out, you push and pop on the top. A queue is, like, first in first out. "
         "I think a stack is used for undo, but, um, I am not sure about a real use for a queue.",
     (16, 2.8), (82, 68, 4)),
    (4, "Um, I just watch videos, like, a lot of videos, and then I try it. Basically I do not have a fixed way, "
        "I mean, I learn when I need it for a project.",
     (12, 2.4), (74, 58, 6)),
]
WPM_WORDS_PER_SEC = 2.45  # about 147 words per minute


def bank_rows() -> dict[int, dict]:
    import csv

    with BANK.open(encoding="utf-8-sig", newline="") as f:
        return {int(r["bank_question_id"]): r for r in csv.DictReader(f)}


def to_question(row: dict) -> Question:
    qtype = "HR" if row["category"] == "HR" else "situational" if row["category"] == "situational" else "technical"
    return Question(
        id=f"bank_{row['bank_question_id']}", text=row["text"], type=qtype, skill=(row["skills"].split(";")[0].strip() or None),
        difficulty=int(row["difficulty"] or 2), source="bank",
        reason=f"Chosen because it is a common {row['category']} question for junior developers.",
    )


def result_from(text: str, gap: tuple[int, float] | None) -> dict:
    words, t = [], 0.6
    for i, w in enumerate(text.split()):
        if gap and i == gap[0]:
            t += gap[1]
        words.append({"word": w, "start": round(t, 2), "end": round(t + 0.34, 2)})
        t += 1 / WPM_WORDS_PER_SEC
    out = {"text": text, "words": words, "duration": round(t + 0.8, 1)}
    if gap:  # the speech service reports measured silences; word gaps are the fallback
        a = words[gap[0] - 1]["end"]
        out["silences"] = [[a, round(a + gap[1], 2)]]
    return out


def main() -> None:
    rows = bank_rows()
    questions = [to_question(rows[b]) for b, *_ in ANSWERS]
    answers: list[AnswerResponse] = []
    for i, (bid, text, gap, p) in enumerate(ANSWERS):
        q = questions[i]
        transcript, metrics = speech.metrics_from(result_from(text, gap), "en")
        posture = PostureSummary(upright_pct=p[0], eye_contact_pct=p[1], fidget_count=p[2], seconds=int(metrics.duration_sec))
        d_score, d_feedback = delivery.rate(metrics, "en", posture, None)
        score = scoring.rubric_score(q, transcript)
        assert score is not None, f"bank question {bid} has no keyword row"
        nxt = questions[i + 1] if i + 1 < len(questions) else None
        answers.append(AnswerResponse(
            session_id="demo", question_id=q.id, transcript=transcript, language=Language.en, speech_metrics=metrics,
            posture=posture, score=score, delivery_score=d_score, delivery_feedback=d_feedback,
            done=nxt is None, next_question=nxt, next_audio_url=None,
        ))
    sess = Session(
        id="demo", user_id="demo-user", role=Role.developer, level=Level.junior, language=Language.en, questions=questions,
        minutes=10, answers=answers, stub=True, status="finished", index=len(questions),
        started_at="2026-12-15T09:00:00+00:00", finished_at="2026-12-15T09:09:00+00:00",
    )
    report = reporting.build_report(sess, progress=[58, 64, 70])
    app_questions = [
        {"id": q.id, "kind": "intro" if q.id == "bank_2" else "hr" if q.type.value == "HR" else "tech", "en": q.text, "bn": q.text,
         "model": {"en": "", "bn": ""}, "keys": {"en": [], "bn": []}, "reason": q.reason}
        for q in questions
    ]
    bundle = {
        "version": 1,
        "note": "Generated by backend/build_demo_session.py. Do not edit by hand.",
        "language": "en", "role": "Developer", "level": "junior",
        "questions": app_questions,
        "start": {"total_questions": len(questions), "question": questions[0].model_dump(mode="json"), "audio_url": None},
        "answers": [a.model_dump(mode="json") for a in answers],
        "report": report.model_dump(mode="json"),
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(bundle, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"wrote {OUT} ({OUT.stat().st_size // 1024} KB): overall {report.overall}/100, "
          f"answer scores {[a.score.overall for a in answers]}, delivery {[a.delivery_score for a in answers]}, "
          f"wpm {report.delivery.wpm}, fillers {report.delivery.fillers}, pauses {report.delivery.pauses}")
    for a in answers:
        print(f"  {a.question_id}: {a.score.feedback}")


if __name__ == "__main__":
    main()
