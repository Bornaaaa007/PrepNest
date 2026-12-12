"""POST /profile/cv and POST /profile/github  (owner: Member 2)."""
from pathlib import Path

from fastapi import APIRouter, File, HTTPException, UploadFile

from .. import config, stubs
from ..schemas import CvProfile, GithubProfile, GithubRequest

router = APIRouter(prefix="/profile", tags=["profile"])

CV_EXTENSIONS = {".pdf", ".docx"}


@router.post("/cv", response_model=CvProfile)
async def parse_cv(file: UploadFile = File(..., description="CV as PDF or DOCX, up to 5 MB.")):
    """Skills, years of experience and projects from a CV. STUB: returns a fixed profile."""
    ext = Path(file.filename or "").suffix.lower()
    if ext not in CV_EXTENSIONS:
        raise HTTPException(415, "Upload a PDF or DOCX file.")
    data = await file.read()
    if not data:
        raise HTTPException(400, "The file is empty.")
    if len(data) > config.MAX_CV_BYTES:
        raise HTTPException(413, "The file is larger than 5 MB.")
    return stubs.stub_cv_profile()


@router.post("/github", response_model=GithubProfile)
async def analyse_github(body: GithubRequest):
    """Languages, repos and skills from a GitHub username. STUB: returns fixed data.

    The real analysis already exists in src/backend/server.py; Member 2 moves it behind this route on Day 2.
    """
    return stubs.stub_github_profile(body.username.strip())
