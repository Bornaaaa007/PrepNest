"""Run from backend/:  python check_gemini.py   (prints why Gemini fails; never prints your key)"""
import os
import time

import httpx
from dotenv import load_dotenv

load_dotenv(".env")
key = os.getenv("GEMINI_API_KEY", "").strip()
models = [m.strip() for m in os.getenv("GEMINI_MODEL", "gemini-3.6-flash").split(",") if m.strip()]

if not key:
    raise SystemExit("PROBLEM: GEMINI_API_KEY is missing from backend/.env")

for model in models:
    start = time.time()
    try:
        r = httpx.post(
            f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
            headers={"x-goog-api-key": key},
            json={"contents": [{"parts": [{"text": "Reply with the word OK"}]}]},
            timeout=60,
        )
        print(f"{model}: status {r.status_code} in {time.time() - start:.1f}s")
        if r.status_code != 200:
            print(r.text[:600].replace(key, "<key>"))
    except httpx.HTTPError as e:
        print(f"{model}: could not connect ({type(e).__name__}) after {time.time() - start:.1f}s")