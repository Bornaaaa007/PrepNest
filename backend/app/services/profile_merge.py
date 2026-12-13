"""Merges the CV profile and the GitHub profile into one (owner: Member 2)."""
import re

from ..schemas import CvProfile, GithubProfile, MergedProfile, Project, Skill
from . import cv_parser

MAX_PROJECTS = 6
MAX_CONFIDENCE = 0.95


def merge_skills(*skill_lists: list[Skill]) -> list[Skill]:
    """One entry per skill (names compared ignoring case).

    A skill seen in two places is more certain than in one. Confidences combine as independent evidence:
    1 - (1 - a) * (1 - b), so 0.6 on the CV and 0.6 on GitHub give 0.84. Capped at 0.95.
    """
    merged: dict[str, dict] = {}
    for skills in skill_lists:
        for skill in skills:
            entry = merged.setdefault(skill.name.strip().lower(), {"name": skill.name.strip(), "doubt": 1.0, "sources": []})
            entry["doubt"] *= 1 - skill.confidence
            for source in skill.sources:
                if source not in entry["sources"]:
                    entry["sources"].append(source)
    result = [
        Skill(name=e["name"], confidence=round(min(1 - e["doubt"], MAX_CONFIDENCE), 2), sources=sorted(e["sources"]))
        for e in merged.values()
    ]
    return sorted(result, key=lambda s: (-s.confidence, s.name.lower()))


def _key(name: str) -> str:
    """"Library Manager", "library-manager" and "library_manager" are the same project."""
    return re.sub(r"[^a-z0-9]", "", name.lower())


def merge_projects(cv: CvProfile | None, github: GithubProfile | None) -> list[Project]:
    projects = list(cv.projects) if cv else []
    seen = {_key(p.name) for p in projects}
    for repo in github.repos if github else []:
        if len(projects) >= MAX_PROJECTS:
            break
        if _key(repo.name) not in seen:
            seen.add(_key(repo.name))
            projects.append(Project(name=repo.name, summary=repo.description, tech=[repo.language] if repo.language else []))
    return projects


def merge(cv: CvProfile | None, github: GithubProfile | None) -> MergedProfile:
    skills = merge_skills(cv.skills if cv else [], github.skills if github else [])
    return MergedProfile(
        skills=skills,
        years_of_experience=cv.years_of_experience if cv else 0,
        projects=merge_projects(cv, github),
        education=cv.education if cv else None,
        detected_role=(cv.detected_role if cv and cv.detected_role else cv_parser.detect_role([s.name for s in skills])),
    )