"""Run from backend/:  python check_judge.py   (scores two sample intros with your real key, no microphone needed)"""
import asyncio

from app import config
from app.schemas import Language, Question
from app.services.judge import llm_score

Q = Question(id="intro", text="Please tell me about yourself.", type="HR", difficulty=1, source="local", reason="r")
SAMPLES = {
    "weak": "Um, my name is Rahim. That is all.",
    "good": "I am Rahim, a final year CSE student. I work mostly with Python and React. In my final project I built "
            "a library system used by two hundred students. I want to join as a junior developer to grow in backend work.",
}


async def main():
    if not config.GEMINI_API_KEY_SECONDARY:
        raise SystemExit("PROBLEM: GEMINI_API_KEY_SECONDARY is missing from backend/.env")
    for name, text in SAMPLES.items():
        s = await llm_score(Q, text, Language.en, "Developer", "junior")
        print(name, "->", f"{s.overall}/5 | {s.feedback}" if s else "FAILED (see the warning above; try check_gemini.py)")


asyncio.run(main())