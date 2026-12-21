"""
PrepNest API. One FastAPI app: CV parsing, question ranking, sessions,
speech analysis, reports and GitHub interview questions.

Run locally: uvicorn app.main:app --reload --port 8000
"""
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from . import config, logging_setup
from .routers import (
    github_questions,
    prepquest,
    profile,
    questions,
    reports,
    score,
    followups,
    session,
    viva,
)
from .schemas import Health
from .services import speech, stt
from .services.store import store

logging_setup.setup_logging(config.LOG_LEVEL)
log = logging_setup.get_logger("main")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    log.info(
        "PrepNest API %s starting: mode=%s database=%s",
        config.VERSION,
        config.MODE,
        "supabase" if store.db_enabled else "off (sessions live in memory only)",
    )
    speech.warmup()
    stt.wake_in_background()  # a scaled-to-zero speech service starts loading its models now
    yield
    if store.db:
        await store.db.aclose()


API_DESCRIPTION = """
PrepNest AI mock interview backend. Every endpoint is listed below, grouped by area.
Open a group, press **Try it out**, fill the fields and press **Execute**.

**Signing in.** Endpoints marked with a lock (PrepQuest progress, GitHub questions) need
`Authorization: Bearer <Supabase access token>`. Press **Authorize**, paste the token and try again.
The other endpoints work without signing in.

**Errors.** Every error has one shape, `{"detail": "...", "request_id": "..."}`, and the same id is sent in the
`X-Request-ID` header, so you can search for it in the Render logs.

**Waking the server.** The free Render plan sleeps after 15 minutes idle. The first call can take up to a minute.
"""

TAGS = [
    {"name": "meta", "description": "Health check."},
    {"name": "profile", "description": "Read a CV or a GitHub account and merge them into one candidate profile."},
    {"name": "questions", "description": "Rank interview questions for a profile and suggest follow-ups."},
    {"name": "session", "description": "One mock interview: start it, submit each answer (audio), finish and get the report."},
    {"name": "reports", "description": "Fetch a finished report for the dashboard."},
    {"name": "score", "description": "Keyword-based 0-100 answer scoring."},
    {"name": "prepquest", "description": "PrepQuest practice list, per-user progress and recommendations."},
    {"name": "viva", "description": "Course viva: pick a course and get a question plan."},
    {"name": "GitHub interview questions", "description": "Interview questions generated from the user's own GitHub projects."},
]

app = FastAPI(
    lifespan=lifespan,
    title="PrepNest API",
    description=API_DESCRIPTION,
    version=config.VERSION,
    openapi_tags=TAGS,
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json",
)

logging_setup.install(app)

app.add_middleware(
    CORSMiddleware,
    allow_origins=config.ALLOWED_ORIGINS,
    allow_origin_regex=config.ALLOWED_ORIGIN_REGEX,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
    expose_headers=["X-Request-ID", "Retry-After"],
)

app.include_router(profile.router)
app.include_router(questions.router)
app.include_router(session.router)
app.include_router(reports.router)
app.include_router(score.router)
app.include_router(followups.router)
app.include_router(prepquest.router)
app.include_router(viva.router)
# GitHub project interview questions (converted from src/backend/server.py)
app.include_router(github_questions.router)


@app.get("/health", response_model=Health, tags=["meta"])
async def health():
    """Health check used by Render and frontend offline detection."""
    return Health(
        ok=True,
        service=config.SERVICE_NAME,
        version=config.VERSION,
        mode=config.MODE,
    )