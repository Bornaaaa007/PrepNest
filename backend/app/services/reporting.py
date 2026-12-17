"""Builds the Report from the answers a session actually stored (Day 2, Member 1).

How the numbers are made (keep this in sync with the pitch):
  overall        = 80% answer quality (mean rubric score x 20, skipped answers count as 0)
                   + 20% delivery score (mean over answers that were spoken)
  wpm / pace     = total words / total speaking minutes; slow < 120, good 120-160, fast > 160
                   (Bangla interviews: 95-135, see delivery.py)
  fluency        = 100 minus 6 points per filler per 100 words and 5 points per long pause, floored at 0
  posture        = mean per-answer posture score over the answers that sent posture data (null when none did):
                   upright % and eye contact %, minus a fidget penalty (delivery.posture_score)
  tips           = up to 3 rule-based tips from the weakest areas (Member 2 can upgrade them with the LLM)
"""
from __future__ import annotations

from statistics import mean
from typing import Optional

from ..schemas import Report, ReportAnswer, ReportDelivery
from . import viva
from .delivery import pace_label, pace_range, posture_score
from .store import Session, now_iso

QUALITY_WEIGHT = 0.8


def _pace(wpm: Optional[float], language: str = "en") -> Optional[str]:
    return pace_label(wpm, language)


def build_report(sess: Session, progress: list[int]) -> Report:
    answered = sess.answers
    rows = [
        ReportAnswer(
            question=sess.questions[i],
            transcript=a.transcript,
            score=a.score,
            speech_metrics=a.speech_metrics,
            posture=a.posture,
            delivery_score=a.delivery_score,
            delivery_feedback=a.delivery_feedback,
        )
        for i, a in enumerate(answered)
    ]

    spoken = [a for a in answered if a.speech_metrics.word_count > 0]
    words = sum(a.speech_metrics.word_count for a in spoken)
    minutes = sum(a.speech_metrics.duration_sec for a in spoken) / 60
    wpm = round(words / minutes, 1) if minutes > 0 and words else None
    fillers = sum(a.speech_metrics.filler_count for a in answered)
    pauses = sum(a.speech_metrics.pause_count for a in answered)
    longest = max((a.speech_metrics.longest_pause_sec for a in answered), default=0.0)
    grammar_vals = [a.speech_metrics.grammar_score for a in spoken if a.speech_metrics.grammar_score is not None]
    posture_vals = [v for v in (posture_score(a.posture) for a in answered) if v is not None]
    delivery_vals = [a.delivery_score for a in spoken if a.delivery_score is not None]

    filler_rate = fillers / words * 100 if words else 0.0
    fluency = max(0, round(100 - 6 * filler_rate - 5 * pauses)) if words else None
    delivery_score = round(mean(delivery_vals)) if delivery_vals else 0

    scored = [a.score.overall for a in answered if a.score.scored]  # an unscored answer must not count as 0
    quality = mean(scored) * 20 if scored else 0
    if not delivery_vals:
        overall = round(quality)
    elif not scored:
        overall = delivery_score
    else:
        overall = round(QUALITY_WEIGHT * quality + (1 - QUALITY_WEIGHT) * delivery_score)
    overall = max(0, min(100, overall))

    delivery = ReportDelivery(
        words=words, wpm=wpm, pace=_pace(wpm, sess.language.value), fillers=fillers, pauses=pauses, longest_pause_sec=round(longest, 1),
        grammar=round(mean(grammar_vals)) if grammar_vals else None, fluency=fluency,
        posture=round(mean(posture_vals)) if posture_vals else None, delivery_score=delivery_score,
    )
    summary = viva.summary(sess) if viva.is_viva(sess) else None
    return Report(
        report_id=sess.id, session_id=sess.id, user_id=sess.user_id, role=sess.role, level=sess.level,
        language=sess.language, created_at=sess.started_at, finished_at=sess.finished_at or now_iso(),
        overall=overall, answers=rows, delivery=delivery, tips=_tips(sess, delivery, filler_rate, summary), progress=[*progress, overall][-5:],
        stub=sess.stub, viva=summary,
    )


# Report tips in the interview's language (plan, Dec 19: "every tip specific and actionable, in English and Bangla").
TIPS = {
    "en": {
        "unanswered": "You left {n} question(s) without an answer. A short, honest attempt scores better than silence.",
        "fast": "You spoke at {wpm:.0f} words per minute. Slow down to {lo} to {hi} so the interviewer can follow.",
        "slow": "You spoke at {wpm:.0f} words per minute. Aim for {lo} to {hi} and keep your sentences moving.",
        "fillers": "You used {n} filler words. Pause silently instead of saying um or like.",
        "pauses": "You paused for more than 2 seconds {n} times. Take a breath, then start with your main point.",
        "posture": "Your posture score was {p} out of 100. Sit tall, look at the camera and keep your hands still.",
        "grammar": "Re-read your answers for subject and verb agreement; short clear sentences help.",
        "star": "Use the STAR steps (situation, task, action, result) for every behavioral answer.",
        "example": "Add one concrete example from your own project to each technical answer.",
        "summary": "Start each answer with a one-sentence summary, then give the detail.",
        "viva": "Revise {topic} first: {points}.",
        "practise": "Practise out loud: a full mock interview every few days builds the habit fast.",
    },
    "bn": {
        "unanswered": "আপনি {n}টি প্রশ্নের উত্তর দেননি। চুপ থাকার চেয়ে ছোট একটা সৎ চেষ্টাও বেশি নম্বর পায়।",
        "fast": "আপনি প্রতি মিনিটে {wpm:.0f}টি শব্দ বলেছেন। একটু ধীরে, {lo} থেকে {hi}টি শব্দের মধ্যে বলুন, যাতে interviewer বুঝতে পারেন।",
        "slow": "আপনি প্রতি মিনিটে {wpm:.0f}টি শব্দ বলেছেন। {lo} থেকে {hi}টি শব্দের লক্ষ্য রাখুন আর বাক্যগুলো থামিয়ে না রেখে এগিয়ে নিন।",
        "fillers": "আপনি {n}টি filler শব্দ (মানে, আসলে, um) ব্যবহার করেছেন। এর বদলে চুপ করে একটু থামুন।",
        "pauses": "আপনি {n} বার ২ সেকেন্ডের বেশি থেমেছেন। একটু শ্বাস নিন, তারপর মূল কথাটা দিয়ে শুরু করুন।",
        "posture": "আপনার বসার ভঙ্গির স্কোর ১০০ এর মধ্যে {p}। সোজা হয়ে বসুন, ক্যামেরার দিকে তাকান আর হাত স্থির রাখুন।",
        "grammar": "উত্তরগুলোতে subject আর verb মিলছে কিনা খেয়াল করুন; ছোট, পরিষ্কার বাক্য সাহায্য করে।",
        "star": "আচরণগত (behavioral) প্রশ্নে STAR ধাপ মেনে বলুন: situation, task, action, result।",
        "example": "প্রতিটা technical উত্তরে নিজের প্রজেক্ট থেকে একটা বাস্তব উদাহরণ দিন।",
        "summary": "প্রতিটা উত্তর এক বাক্যের সারাংশ দিয়ে শুরু করুন, তারপর বিস্তারিত বলুন।",
        "viva": "আগে {topic} ঝালিয়ে নিন: {points}।",
        "practise": "জোরে জোরে অনুশীলন করুন: কয়েক দিন পরপর একটা পুরো mock interview দিলে অভ্যাস দ্রুত তৈরি হয়।",
    },
}


def _tips(sess: Session, d: ReportDelivery, filler_rate: float, viva_summary=None) -> list[str]:
    t = TIPS.get(sess.language.value, TIPS["en"])
    skipped = sum(1 for a in sess.answers if a.speech_metrics.word_count == 0)
    unanswered = sess.total - len(sess.answers)
    candidates: list[tuple[float, str]] = []  # (urgency, tip): the most urgent three are shown
    if skipped + unanswered:
        candidates.append((100, t["unanswered"].format(n=skipped + unanswered)))
    lo, hi = pace_range(sess.language.value)
    if d.pace in ("fast", "slow"):
        candidates.append((70, t[d.pace].format(wpm=d.wpm, lo=lo, hi=hi)))
    if filler_rate >= 3:
        candidates.append((60 + filler_rate, t["fillers"].format(n=d.fillers)))
    if d.pauses >= 2:
        candidates.append((55, t["pauses"].format(n=d.pauses)))
    if d.posture is not None and d.posture < 70:
        candidates.append((50, t["posture"].format(p=d.posture)))
    if d.grammar is not None and d.grammar < 80:
        candidates.append((45, t["grammar"]))
    weak = [a for a in sess.answers if a.score.structure is not None and a.score.structure <= 3]
    if weak and viva_summary is None:
        candidates.append((40, t["star"]))
    if viva_summary is not None:  # a viva has no projects to give an example from: point at the weakest topic instead
        worst = viva_summary.topics[0] if viva_summary.topics else None
        if worst is not None and worst.status != "strong":
            points = ", ".join(worst.missed_points[:2]) or worst.topic
            candidates.append((90, t["viva"].format(topic=worst.topic, points=points)))
    else:
        candidates.append((10, t["example"]))
    candidates.append((9, t["summary"]))
    candidates.append((8, t["practise"]))
    return [tip for _, tip in sorted(candidates, key=lambda c: -c[0])[:3]]
