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
    for o in (
        os.getenv("ALLOWED_ORIGINS")
        or "http://localhost:5173,http://127.0.0.1:5173,https://prep-nest-edu.vercel.app"
    ).split(",")
    if o.strip()
]
# Vercel preview deployments get a new URL per branch, so allow them by pattern.
ALLOWED_ORIGIN_REGEX = os.getenv("ALLOWED_ORIGIN_REGEX", r"https://prep-nest-edu[a-z0-9-]*\.vercel\.app")

# Speech-to-text on answers through the speech service (see STT_URL). false = answers get the stub transcript.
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
# Speech service (Member 3, speech-service/ on Modal), e.g. https://<workspace>--prepnest-stt.modal.run
# Empty = answers keep the stub transcript and questions use the browser voice.
STT_URL = os.getenv("STT_URL", "").strip().rstrip("/")
# Optional shared secret, the same value as STT_TOKEN in the Modal secret "prepnest-stt".
STT_TOKEN = os.getenv("STT_TOKEN", "").strip()
# A scaled-to-zero service first loads its models (cold start), and Bangla takes roughly 1 second per second of audio.
# Measured on Modal (2 cores): Bangla 1.2-1.9 s per second of audio, so a 90 s Bangla answer can take about 170 s.
STT_TIMEOUT_SEC = float(os.getenv("STT_TIMEOUT_SEC", "240"))
# Interviewer voice: audio_url points at the speech service's cached /tts. false = browser speechSynthesis.
TTS_ENABLED = os.getenv("TTS_ENABLED", "true").strip().lower() in ("1", "true", "yes", "on")
# Grammar check on English answers (LanguageTool public API, free, no key). Empty = no grammar score.
LANGUAGETOOL_URL = os.getenv("LANGUAGETOOL_URL", "https://api.languagetool.org/v2/check").strip()
GRAMMAR_TIMEOUT_SEC = float(os.getenv("GRAMMAR_TIMEOUT_SEC", "5"))


LOG_LEVEL = os.getenv("LOG_LEVEL", "INFO").strip().upper()

# ---- Rate limits and per-user quota on POST /session/start (Day 4, Member 1). See services/limits.py.
# One switch for all of it. Tests turn it off in conftest.py.
RATE_LIMIT_ENABLED = os.getenv("RATE_LIMIT_ENABLED", "true").strip().lower() in ("1", "true", "yes", "on")
# Burst limits over a sliding 10 minute window: protect the speech service and the free Render instance.
RATE_LIMIT_IP_PER_10MIN = int(os.getenv("RATE_LIMIT_IP_PER_10MIN", "20"))
RATE_LIMIT_USER_PER_10MIN = int(os.getenv("RATE_LIMIT_USER_PER_10MIN", "5"))
# Interviews a user may start in any rolling 24 hours. Free and paid are separate numbers.
QUOTA_FREE_PER_DAY = int(os.getenv("QUOTA_FREE_PER_DAY", "3"))
QUOTA_PAID_PER_DAY = int(os.getenv("QUOTA_PAID_PER_DAY", "20"))
# Comma separated user ids that skip the quota and the per-user limit (the Demo Day account). The IP limit still applies.
QUOTA_EXEMPT_USER_IDS = {u.strip() for u in os.getenv("QUOTA_EXEMPT_USER_IDS", "demo-user").split(",") if u.strip()}
# Proxies in front of the app that append to X-Forwarded-For (Render adds one). The client IP is that many entries from the right.
TRUSTED_PROXY_HOPS = int(os.getenv("TRUSTED_PROXY_HOPS", "1"))

# ---- Follow-up question after an answer (15 and 20 minute interviews). See services/followup.py.
# Gemini is only used when GEMINI_API_KEY is set. GEMINI_MODEL may list several models, comma separated (tried in order).
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
GEMINI_MODELS = [m.strip() for m in os.getenv("GEMINI_MODEL", "gemini-3.6-flash").split(",") if m.strip()]
FOLLOWUP_ENABLED = os.getenv("FOLLOWUP_ENABLED", "true").strip().lower() in ("1", "true", "yes", "on")
# The answer waits for this call, so keep it short: on a timeout the interview simply carries on without a follow-up.
FOLLOWUP_TIMEOUT_SEC = float(os.getenv("FOLLOWUP_TIMEOUT_SEC", "8"))

# ---- LLM scoring of intro, CV, GitHub, soft-skill and follow-up answers (services/judge.py).
# Intro, CV, GitHub and soft-skill scoring use GEMINI_API_KEY_SECONDARY. Any other judged answer uses GEMINI_API_KEY.
GEMINI_API_KEY_SECONDARY = os.getenv("GEMINI_API_KEY_SECONDARY", "").strip()
JUDGE_ENABLED = os.getenv("JUDGE_ENABLED", "true").strip().lower() in ("1", "true", "yes", "on")
JUDGE_TIMEOUT_SEC = float(os.getenv("JUDGE_TIMEOUT_SEC", "15"))