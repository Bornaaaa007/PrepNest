"""Run from backend/:  python check_gemini.py   (prints why Gemini fails; never prints your key)"""
import os
import time

import httpx
from dotenv import load_dotenv

load_dotenv(".env", override=True)  # .env wins over variables already set in the terminal
models = [m.strip() for m in os.getenv("GEMINI_MODEL", "gemini-3.6-flash").split(",") if m.strip()]

for name in ("GEMINI_API_KEY", "GEMINI_API_KEY_SECONDARY"):
    key = os.getenv(name, "").strip()
    if not key:
        print(f"\n{name}: missing from backend/.env")
        continue
    print(f"\n{name} (length {len(key)}, ends with {key[-4:]})")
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