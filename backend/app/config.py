"""Settings, read once from environment variables (see backend/.env.example)."""
import os

from dotenv import load_dotenv

load_dotenv()

SERVICE_NAME = "prepnest-api"
VERSION = "0.1.0"

# "stub" = every endpoint returns fixed JSON. Day 2 onwards each piece flips to live behind the same shape.
MODE = os.getenv("API_MODE", "stub").strip().lower()

# Frontend origins allowed to call this API. Comma separated.
ALLOWED_ORIGINS = [
    o.strip()
    for o in os.getenv(
        "ALLOWED_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173,https://prep-nest-edu.vercel.app",
    ).split(",")
    if o.strip()
]
# Vercel preview deployments get a new URL per branch, so allow them by pattern.
ALLOWED_ORIGIN_REGEX = os.getenv("ALLOWED_ORIGIN_REGEX", r"https://prep-nest-edu[a-z0-9-]*\.vercel\.app")

# Speech-to-text on answers (Whisper, see app/services/speech.py). false = answers get the stub transcript.
STT_ENABLED = os.getenv("STT_ENABLED", "true").strip().lower() in ("1", "true", "yes", "on")

MAX_CV_BYTES = 5 * 1024 * 1024
MAX_AUDIO_BYTES = 10 * 1024 * 1024

# Used from Day 2 (session state machine writes rows). Server side only, never in the frontend.
SUPABASE_URL = os.getenv("SUPABASE_URL", "").strip()
SUPABASE_SERVICE_ROLE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
# Optional: raises the GitHub API limit for /profile/github from 60 to 5000 requests an hour.
GITHUB_TOKEN = os.getenv("GITHUB_TOKEN", "").strip()
# Database writes must never stall an interview: give up on a write after this many seconds (it is logged, not raised).
DB_TIMEOUT_SEC = float(os.getenv("DB_TIMEOUT_SEC", "4"))
# Speech service (Day 3). Empty = answers keep the stub transcript.
STT_URL = os.getenv("STT_URL", "").strip().rstrip("/")


LOG_LEVEL = os.getenv("LOG_LEVEL", "INFO").strip().upper()
