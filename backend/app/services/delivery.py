"""Delivery score (0 to 100) and plain-language feedback for one spoken answer (Member 3, Day 4).

    score, feedback = rate(metrics, "en", posture)
    -> 74, "Almost no filler words. You spoke at 182 words per minute, a bit fast. Slow down to 120 to 160 ..."

How the score is made (keep in sync with the pitch and the results page)

  part      weight  100 points when                         loses
  pace        30    wpm inside the target range             2 points per wpm outside it
  fillers     25    up to 2 filler words per 100 words      10 points per extra filler per 100 words
  pauses      20    no pause over 2 s                       20 points per long pause per minute (answers
                                                            under a minute count as one minute), 5 more
                                                            per second the longest goes past 4 s
  grammar     15    no grammar errors (English only)        grammar_score from grammar.py
  posture     10    upright and looking at the camera       posture_score() below

A part with no data (no wpm under 3 seconds, no grammar for Bangla, no camera) is left out and the
weights of the others are scaled up. Answers under 10 seconds of speech are capped at 60: a short
answer cannot show steady delivery.

Target pace: 120 to 160 words per minute in English. Bangla words are longer (more syllables, and
suffixes are written into the word), so the same speaker says fewer of them: with the same neural voice
and speed, our Bangla test questions came out at about 75% of the English word rate. The Bangla target
is therefore 95 to 135 words per minute. Re-check both ranges with the Dec 18 recordings.

Feedback is in the answer's language: English for "en", Bangla (with English tech words) for "bn".
"""
from __future__ import annotations

from typing import Optional

from ..schemas import PostureSummary, SpeechMetrics

PACE = {"en": (120, 160), "bn": (95, 135)}
WEIGHTS = {"pace": 30, "fillers": 25, "pauses": 20, "grammar": 15, "posture": 10}
SHORT_SEC = 10  # under this much speech, the score is capped
SHORT_CAP = 60
GOOD = 85  # a part at or above this is praised
WEAK = 75  # a part below this gets a tip

TEXT = {
    "en": {
        "slow": "You spoke at {wpm:.0f} words per minute, a bit slow. Aim for {lo} to {hi} and keep your sentences moving.",
        "fast": "You spoke at {wpm:.0f} words per minute, a bit fast. Slow down to {lo} to {hi} so the interviewer can follow.",
        "fillers": "You used {n} filler words ({top}). When you need a moment, pause silently instead.",
        "pauses": "You paused for more than 2 seconds {n} time(s), the longest for {s:.0f} seconds. Take a breath, then go on with your main point.",
        "grammar": "Watch your grammar ({rate:.0f} errors per 100 words). {tip}",
        "posture": "Sit upright and look at the camera ({detail}).",
        "fidget": "Try to keep your hands and head still ({n} fidgets).",
        "short": "Your answer was very short ({s:.0f} seconds). Aim for 30 to 90 seconds with one concrete example.",
        "noisy": "There was a lot of background noise; a quieter room will make you easier to hear.",
        "good_pace": "Good pace.",
        "good_fillers": "Almost no filler words.",
        "good_pauses": "Smooth, with no long pauses.",
        "good_posture": "Good posture and eye contact.",
        "all_good": "Clear, steady delivery. Keep it up.",
        "silent": "We could not hear an answer. Check that your microphone is on and not muted, then speak a little closer to it.",
        "noise_only": "We only heard background noise, no answer. Move somewhere quieter and check your microphone.",
        "unreadable": "We could not read this recording. Please answer again; if it keeps happening, try Chrome.",
        "upright": "{p:.0f}% upright", "eye": "{p:.0f}% eye contact",
    },
    "bn": {
        "slow": "আপনি প্রতি মিনিটে {wpm:.0f}টি শব্দ বলেছেন, একটু ধীর। {lo} থেকে {hi}টি শব্দের মধ্যে রাখার চেষ্টা করুন।",
        "fast": "আপনি প্রতি মিনিটে {wpm:.0f}টি শব্দ বলেছেন, একটু দ্রুত। একটু ধীরে, {lo} থেকে {hi}টি শব্দের মধ্যে বলুন, যাতে interviewer বুঝতে পারেন।",
        "fillers": "আপনি {n}টি filler শব্দ ব্যবহার করেছেন ({top})। ভাবার দরকার হলে চুপ করে একটু থামুন।",
        "pauses": "আপনি {n} বার ২ সেকেন্ডের বেশি থেমেছেন, সবচেয়ে লম্বা বিরতি {s:.0f} সেকেন্ড। একটু শ্বাস নিয়ে মূল কথাটা বলে যান।",
        "grammar": "{tip}",
        "posture": "সোজা হয়ে বসুন আর ক্যামেরার দিকে তাকান ({detail})।",
        "fidget": "হাত আর মাথা স্থির রাখার চেষ্টা করুন ({n} বার নড়াচড়া)।",
        "short": "উত্তরটা খুব ছোট ছিল ({s:.0f} সেকেন্ড)। একটা উদাহরণসহ ৩০ থেকে ৯০ সেকেন্ড বলার চেষ্টা করুন।",
        "noisy": "পেছনে অনেক শব্দ ছিল; শান্ত জায়গায় বললে আপনার কথা আরও পরিষ্কার শোনা যাবে।",
        "good_pace": "কথার গতি ভালো ছিল।",
        "good_fillers": "প্রায় কোনো filler শব্দ নেই।",
        "good_pauses": "লম্বা বিরতি ছাড়াই সাবলীলভাবে বলেছেন।",
        "good_posture": "বসার ভঙ্গি আর চোখের যোগাযোগ ভালো ছিল।",
        "all_good": "পরিষ্কার ও সাবলীল উপস্থাপনা। এভাবেই চালিয়ে যান।",
        "silent": "কোনো উত্তর শোনা যায়নি। মাইক্রোফোন চালু আর unmute আছে কিনা দেখুন, তারপর একটু কাছে থেকে কথা বলুন।",
        "noise_only": "শুধু পেছনের শব্দ শোনা গেছে, কোনো উত্তর না। একটু শান্ত জায়গায় যান আর মাইক্রোফোন দেখে নিন।",
        "unreadable": "রেকর্ডিংটা পড়া যায়নি। আবার উত্তর দিন; বারবার হলে Chrome ব্যবহার করে দেখুন।",
        "upright": "সোজা {p:.0f}%", "eye": "চোখে চোখ {p:.0f}%",
    },
}


def _t(language: str) -> dict:
    return TEXT.get(language, TEXT["en"])


def _clamp(x: float) -> float:
    return max(0.0, min(100.0, x))


def pace_range(language: str) -> tuple[int, int]:
    return PACE.get(language, PACE["en"])


def pace_label(wpm: Optional[float], language: str = "en") -> Optional[str]:
    if wpm is None:
        return None
    lo, hi = pace_range(language)
    return "slow" if wpm < lo else "fast" if wpm > hi else "good"


def posture_score(p: Optional[PostureSummary]) -> Optional[int]:
    """One 0-100 number for the camera data of an answer: the mean of upright % and eye contact %, minus
    5 points per fidget per minute beyond 2 (at most 30). None when the camera sent nothing useful."""
    if p is None:
        return None
    parts = [v for v in (p.upright_pct, p.eye_contact_pct) if v is not None]
    if not parts:
        return None
    s = sum(parts) / len(parts)
    if p.fidget_count is not None and p.seconds:
        per_min = p.fidget_count / max(p.seconds / 60, 0.25)
        s -= min(30.0, 5 * max(0.0, per_min - 2))
    return round(_clamp(s))


def _parts(m: SpeechMetrics, language: str, posture: Optional[PostureSummary]) -> dict[str, Optional[float]]:
    lo, hi = pace_range(language)
    pace = None
    if m.wpm is not None:
        off = lo - m.wpm if m.wpm < lo else m.wpm - hi if m.wpm > hi else 0
        pace = _clamp(100 - 2 * off)
    rate = m.filler_count / max(m.word_count, 1) * 100
    minutes = max(m.duration_sec / 60, 1.0)
    pauses = _clamp(100 - 20 * (m.pause_count / minutes) - 5 * max(0.0, m.longest_pause_sec - 4))
    return {
        "pace": pace,
        "fillers": _clamp(100 - 10 * max(0.0, rate - 2)),
        "pauses": pauses,
        "grammar": float(m.grammar_score) if m.grammar_score is not None else None,
        "posture": posture_score(posture),
    }


def speaking_seconds(m: SpeechMetrics) -> float:
    """Time from the first to the last word, from wpm when known, else the clip length."""
    if m.wpm:
        return m.word_count / m.wpm * 60
    return m.duration_sec


def rate(
    m: SpeechMetrics, language: str = "en", posture: Optional[PostureSummary] = None, quality: Optional[dict] = None
) -> tuple[Optional[int], Optional[str]]:
    """Delivery score and feedback for one answer. (None, tip) when nothing was said."""
    t = _t(language)
    quality = quality or {}
    if m.word_count == 0:
        key = "unreadable" if quality.get("unreadable") else "noise_only" if quality.get("noisy") else "silent"
        return None, t[key]

    parts = _parts(m, language, posture)
    used = {k: v for k, v in parts.items() if v is not None}
    score = sum(WEIGHTS[k] * v for k, v in used.items()) / sum(WEIGHTS[k] for k in used)
    short = speaking_seconds(m) < SHORT_SEC
    if short:
        score = min(score, SHORT_CAP)

    # tips, weakest part first
    lo, hi = pace_range(language)
    tips: list[tuple[float, str]] = []
    if parts["pace"] is not None and parts["pace"] < WEAK:
        tips.append((parts["pace"], t["slow" if m.wpm < lo else "fast"].format(wpm=m.wpm, lo=lo, hi=hi)))
    if parts["fillers"] < WEAK:
        top = ", ".join(f'"{w}"' for w, _ in sorted(m.fillers.items(), key=lambda kv: -kv[1])[:2])
        tips.append((parts["fillers"], t["fillers"].format(n=m.filler_count, top=top)))
    if parts["pauses"] < WEAK and m.pause_count:
        tips.append((parts["pauses"], t["pauses"].format(n=m.pause_count, s=m.longest_pause_sec)))
    if parts["grammar"] is not None and parts["grammar"] < WEAK:
        tip = m.grammar_tip or ""
        tips.append((parts["grammar"], t["grammar"].format(rate=m.grammar_errors_per_100_words or 0, tip=tip).strip()))
    if parts["posture"] is not None and parts["posture"] < WEAK and posture is not None:
        fidgety = posture.fidget_count and posture.seconds and posture.fidget_count / max(posture.seconds / 60, 0.25) > 4
        low = [t[k].format(p=v) for k, v in (("upright", posture.upright_pct), ("eye", posture.eye_contact_pct))
               if v is not None and v < WEAK]
        if low:
            tips.append((parts["posture"], t["posture"].format(detail=", ".join(low))))
        elif fidgety:
            tips.append((parts["posture"], t["fidget"].format(n=posture.fidget_count)))
    tips.sort(key=lambda x: x[0])

    praise = [t[f"good_{k}"] for k in ("pace", "fillers", "pauses", "posture")
              if parts[k] is not None and parts[k] >= GOOD and not (k == "pauses" and m.pause_count)]
    lines: list[str] = []
    if short:
        lines.append(t["short"].format(s=speaking_seconds(m)))
    elif praise and tips:
        lines.append(praise[0])
    lines += [tip for _, tip in tips[: 1 if short else 2]]
    if not lines:
        lines.append(t["all_good"])
    if quality.get("noisy"):
        lines.append(t["noisy"])
    return round(score), " ".join(lines)
