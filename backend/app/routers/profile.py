"""POST /profile/cv and POST /profile/github  (owner: Member 2)."""
from pathlib import Path

from fastapi import APIRouter, File, HTTPException, UploadFile

from .. import config
from ..schemas import CvProfile, GithubProfile, GithubRequest, MergedProfile, MergeRequest, Project, Skill
from ..services import cv_parser, github, profile_merge

router = APIRouter(prefix="/profile", tags=["profile"])

CV_EXTENSIONS = {".pdf", ".docx"}


@router.post("/cv", response_model=CvProfile)
async def parse_cv(file: UploadFile = File(..., description="CV as PDF or DOCX, up to 5 MB.")):
    """Skills (with confidence), years of experience, projects, education and likely role from a CV."""
    ext = Path(file.filename or "").suffix.lower()
    if ext not in CV_EXTENSIONS:
        raise HTTPException(415, "Upload a PDF or DOCX file.")
    data = await file.read()
    if not data:
        raise HTTPException(400, "The file is empty.")
    if len(data) > config.MAX_CV_BYTES:
        raise HTTPException(413, "The file is larger than 5 MB.")
    try:
        text = cv_parser.extract_text(data, ext)
    except Exception:
        raise HTTPException(422, "Could not read this file.")
    if not text.strip():
        raise HTTPException(422, "No text found. A scanned CV cannot be read.")
    scored = cv_parser.skill_confidences(text)
    projects = [Project(**d) for d in cv_parser.find_project_details(text)]
    return CvProfile(
        skills=[Skill(name=name, confidence=conf, sources=["cv"]) for name, conf in scored],
        years_of_experience=cv_parser.find_years(text),
        projects=projects or [Project(name=n) for n in cv_parser.find_roles(text)[:3]],
        education=cv_parser.find_education(text),
        detected_role=cv_parser.detect_role([name for name, _ in scored]),
    )


@router.post("/github", response_model=GithubProfile)
async def analyse_github(body: GithubRequest):
    """Languages, top repos and skills (with confidence) from a public GitHub username or profile link."""
    return await github.analyse(body.username)


@router.post("/merge", response_model=MergedProfile)
async def merge_profiles(body: MergeRequest):
    """One profile from the CV result and the GitHub result. A skill found in both gets a higher confidence."""
    if body.cv is None and body.github is None:
        raise HTTPException(400, "Send a CV profile, a GitHub profile, or both.")
    return profile_merge.merge(body.cv, body.github)