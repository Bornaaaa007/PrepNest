"""Merges the CV profile and GitHub profile into one profile (owner: Member 2)."""

import re

from ..schemas import (
    CvProfile,
    GithubProfile,
    MergedProfile,
    Project,
    Skill,
)
from . import cv_parser

MAX_PROJECTS = 6
MAX_CONFIDENCE = 0.95


def merge_skills(*skill_lists: list[Skill]) -> list[Skill]:
    """Merge duplicate skills and combine confidence from independent sources."""
    merged: dict[str, dict] = {}

    for skills in skill_lists:
        for skill in skills:
            key = skill.name.strip().lower()

            entry = merged.setdefault(
                key,
                {
                    "name": skill.name.strip(),
                    "doubt": 1.0,
                    "sources": [],
                },
            )

            entry["doubt"] *= 1 - skill.confidence

            for source in skill.sources:
                if source not in entry["sources"]:
                    entry["sources"].append(source)

    result = [
        Skill(
            name=entry["name"],
            confidence=round(
                min(1 - entry["doubt"], MAX_CONFIDENCE),
                2,
            ),
            sources=sorted(entry["sources"]),
        )
        for entry in merged.values()
    ]

    return sorted(
        result,
        key=lambda skill: (-skill.confidence, skill.name.lower()),
    )


def _key(name: str) -> str:
    """Normalize project names for duplicate detection."""
    return re.sub(r"[^a-z0-9]", "", name.lower())


def merge_projects(
    cv: CvProfile | None,
    github: GithubProfile | None,
) -> list[Project]:
    projects = list(cv.projects) if cv else []
    seen = {_key(project.name) for project in projects}

    for repo in github.repos if github else []:
        if len(projects) >= MAX_PROJECTS:
            break

        key = _key(repo.name)

        if key not in seen:
            seen.add(key)

            projects.append(
                Project(
                    name=repo.name,
                    summary=repo.description,
                    tech=[repo.language] if repo.language else [],
                )
            )

    return projects


def merge_experience(cv: CvProfile | None):
    """Experience entries come from the CV; GitHub does not provide job history."""
    return list(cv.experience) if cv else []


def merge_gap_years(cv: CvProfile | None):
    """Education gaps are derived from CV education dates."""
    return cv.gap_years if cv else None


def merge(
    cv: CvProfile | None,
    github: GithubProfile | None,
) -> MergedProfile:
    skills = merge_skills(
        cv.skills if cv else [],
        github.skills if github else [],
    )

    return MergedProfile(
        skills=skills,
        years_of_experience=(
            cv.years_of_experience if cv else 0
        ),
        projects=merge_projects(cv, github),
        education=cv.education if cv else None,
        detected_role=(
            cv.detected_role
            if cv and cv.detected_role
            else cv_parser.detect_role(
                [skill.name for skill in skills]
            )
        ),
        experience=merge_experience(cv),
        gap_years=merge_gap_years(cv),
    )