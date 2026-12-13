"""Reads a public GitHub profile: languages, top repos and skills (owner: Member 2).

Replaces the stub behind POST /profile/github. Needs no key; an optional GITHUB_TOKEN raises GitHub's rate limit
from 60 to 5000 requests an hour.
"""
import asyncio
import re
from collections import Counter

import httpx
from fastapi import HTTPException

from .. import config
from ..schemas import GithubProfile, GithubRepo, Skill
from . import cv_parser

API = "https://api.github.com"
MAX_LANGUAGE_REPOS = 8  # repos whose language bytes are counted (one request each)
MAX_REPOS_SHOWN = 6
TRANSPORT: httpx.AsyncBaseTransport | None = None  # tests put a fake GitHub here

# GitHub language name -> skill name, when they differ. Languages in IGNORED are not skills.
LANGUAGE_SKILL = {"Jupyter Notebook": "Python", "Dockerfile": "Docker"}
IGNORED = {"Shell", "Makefile", "Batchfile", "PowerShell", "TeX", "Roff", "CMake", "Procfile"}

USERNAME = re.compile(r"^(?:(?:https?://)?(?:www\.)?github\.com/)?@?([A-Za-z0-9][A-Za-z0-9-]{0,38})/?$")


def parse_username(text: str) -> str:
    """Accepts "octocat", "@octocat" or "https://github.com/octocat"."""
    match = USERNAME.match(text.strip())
    if not match:
        raise HTTPException(400, "Give a GitHub username or a link like https://github.com/username")
    return match.group(1)


async def _get(client: httpx.AsyncClient, path: str, params: dict | None = None):
    r = await client.get(f"{API}{path}", params=params)
    if r.status_code == 404:
        raise HTTPException(404, "GitHub user not found.")
    if r.status_code in (403, 429):
        raise HTTPException(429, "GitHub rate limit reached. Try again in a few minutes.")
    r.raise_for_status()
    return r.json()


async def _languages(client: httpx.AsyncClient, user: str, repo: str) -> dict[str, int]:
    """Bytes of code per language for one repo. A failure here only means less detail, so it is not fatal."""
    try:
        return await _get(client, f"/repos/{user}/{repo}/languages")
    except (HTTPException, httpx.HTTPError):
        return {}


def _skill_name(language: str) -> str | None:
    return None if language in IGNORED else LANGUAGE_SKILL.get(language, language)


async def analyse(username: str) -> GithubProfile:
    user = parse_username(username)
    headers = {"Accept": "application/vnd.github+json", "User-Agent": "PrepNest"}
    if config.GITHUB_TOKEN:
        headers["Authorization"] = f"Bearer {config.GITHUB_TOKEN}"

    try:
        async with httpx.AsyncClient(headers=headers, timeout=10, transport=TRANSPORT) as client:
            repos = await _get(client, f"/users/{user}/repos", {"per_page": 100, "sort": "pushed", "type": "owner"})
            own = [r for r in repos if not r.get("fork")]  # forks are other people's code
            per_repo = await asyncio.gather(*(_languages(client, user, r["name"]) for r in own[:MAX_LANGUAGE_REPOS]))
    except httpx.HTTPError:
        raise HTTPException(502, "Could not reach GitHub.")

    # Share of code per language.
    code = Counter()
    for langs in per_repo:
        for lang, size in langs.items():
            if lang not in IGNORED:
                code[lang] += size
    if not code:  # no detail available: count each repo's main language once
        code.update(r["language"] for r in own if r.get("language") and r["language"] not in IGNORED)
    total = sum(code.values()) or 1
    languages = {lang: round(size / total, 2) for lang, size in code.most_common(8)}

    # Skills: from languages, and from topics, names and descriptions (frameworks such as React or Docker).
    repos_using: Counter = Counter()
    for r in own:
        found = set(cv_parser.find_skills(" ".join(
            [r["name"].replace("-", " ").replace("_", " "), r.get("description") or "", *(r.get("topics") or [])]
        )))
        if r.get("language") and _skill_name(r["language"]):
            found.add(_skill_name(r["language"]))
        repos_using.update(found)

    share = Counter()
    for lang, value in languages.items():
        if _skill_name(lang):
            share[_skill_name(lang)] += value

    skills = []
    for name in set(repos_using) | {s for s, v in share.items() if v >= 0.05}:
        # 0.4 to start, +0.1 per repo that uses it (up to 4), +0.2 x its share of all code. Capped at 0.9.
        conf = min(0.9, 0.4 + 0.1 * min(repos_using[name], 4) + 0.2 * share[name])
        skills.append(Skill(name=name, confidence=round(conf, 2), sources=["github"]))
    skills.sort(key=lambda s: -s.confidence)

    top = sorted(own, key=lambda r: -r.get("stargazers_count", 0))[:MAX_REPOS_SHOWN]  # ties keep newest first
    return GithubProfile(
        username=user,
        languages=languages,
        repos=[
            GithubRepo(
                name=r["name"],
                url=r["html_url"],
                language=r.get("language"),
                stars=r.get("stargazers_count", 0),
                description=r.get("description") or "",
            )
            for r in top
        ],
        skills=skills,
    )