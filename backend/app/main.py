"""
PrepNest API. One FastAPI app: CV parsing, question ranking, sessions, speech analysis and reports.

Run locally:   uvicorn app.main:app --reload --port 8000     (from the backend/ folder)
Docs:          http://localhost:8000/docs
"""
import threading
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from . import config
from .routers import profile, questions, reports, session
from .services import speech
from .schemas import Health

@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Load Whisper in the background so the server starts at once and the first answer is not slow."""
    threading.Thread(target=speech.warmup, daemon=True).start()
    yield


app = FastAPI(
    title="PrepNest API",
    description="AI mock interview backend. Endpoints return fixed stub JSON until each piece goes live.",
    version=config.VERSION,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=config.ALLOWED_ORIGINS,
    allow_origin_regex=config.ALLOWED_ORIGIN_REGEX,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)

app.include_router(profile.router)
app.include_router(questions.router)
app.include_router(session.router)
app.include_router(reports.router)


@app.get("/health", response_model=Health, tags=["meta"])
async def health():
    """Cheap check used by Render and by the frontend's offline detection."""
    return Health(ok=True, service=config.SERVICE_NAME, version=config.VERSION, mode=config.MODE)
