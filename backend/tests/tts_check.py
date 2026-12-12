"""Manual TTS check: speak one 7-question interview in English and Bangla.

Not a pytest test (needs internet). Run from backend/:
    pip install edge-tts
    python tests/tts_check.py out_dir            # one voice per language
    python tests/tts_check.py out_dir --stitch   # also the split-and-stitch Bangla

Writes q1_en.mp3 ... q7_bn.mp3 plus interview_en.mp3 / interview_bn.mp3 (all 7 joined).
Questions: Developer, junior, from the question bank (ids in brackets), easy to harder.
"""
import asyncio
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from app.services.tts import speak  # noqa: E402

INTERVIEW = [
    (2, "Tell me about yourself and why you are interested in this role.",
     "নিজের সম্পর্কে কিছু বলুন, আর এই role টিতে আপনি কেন আগ্রহী?"),
    (14, "What is the difference between an array and a linked list, and when would you use each?",
     "array আর linked list এর মধ্যে পার্থক্য কী, আর কখন কোনটা ব্যবহার করবেন?"),
    (20, "What is the difference between GET, POST, PUT and DELETE?",
     "GET, POST, PUT আর DELETE এর মধ্যে পার্থক্য কী?"),
    (17, "What is the difference between Git and GitHub, and how do you resolve a merge conflict?",
     "Git আর GitHub এর মধ্যে পার্থক্য কী, আর একটা merge conflict আপনি কিভাবে resolve করেন?"),
    (64, "What does the this keyword refer to in JavaScript, and how do arrow functions change it?",
     "JavaScript এ this keyword কী বোঝায়, আর arrow function এটাকে কিভাবে বদলে দেয়?"),
    (92, "What is SQL injection, and how do you prevent it?",
     "SQL injection কী, আর এটা কিভাবে prevent করবেন?"),
    (36, "Tell me about a time you had to ask for help. Why, and what happened?",
     "এমন একটা সময়ের কথা বলুন যখন আপনাকে কারো কাছে help চাইতে হয়েছিল। কেন, আর তারপর কী হয়েছিল?"),
]


async def main(out: str, stitch: bool) -> None:
    os.makedirs(out, exist_ok=True)
    runs = [("en", False), ("bn", False)] + ([("bn", True)] if stitch else [])
    for lang, st in runs:
        tag = lang + ("_stitch" if st else "")
        joined = []
        for i, (qid, en, bn) in enumerate(INTERVIEW, 1):
            audio = await speak(en if lang == "en" else bn, lang, stitch=st)
            with open(os.path.join(out, f"q{i}_{tag}.mp3"), "wb") as f:
                f.write(audio)
            joined.append(audio)
            # 48 kbit/s MP3, so bytes / 6000 is the length in seconds.
            print(f"q{i} [{qid}] {tag}: {len(audio) / 6000:.1f}s")
        with open(os.path.join(out, f"interview_{tag}.mp3"), "wb") as f:
            f.write(b"".join(joined))


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    asyncio.run(main(args[0] if args else "tts_out", "--stitch" in sys.argv))
