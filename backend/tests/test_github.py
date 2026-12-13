"""Checks POST /profile/github against a fake GitHub (no internet needed)."""
import httpx
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.services import github

client = TestClient(app)

REPOS = [
    {"name": "api-server", "html_url": "https://github.com/octocat/api-server", "language": "Python", "stargazers_count": 5,
     "description": "REST API built with FastAPI", "topics": ["fastapi", "docker"], "fork": False},
    {"name": "web-app", "html_url": "https://github.com/octocat/web-app", "language": "JavaScript", "stargazers_count": 1,
     "description": None, "topics": ["react"], "fork": False},
    {"name": "someone-elses", "html_url": "https://github.com/octocat/someone-elses", "language": "Go",
     "stargazers_count": 900, "description": "forked", "topics": [], "fork": True},
]
LANGUAGES = {
    "api-server": {"Python": 9000, "Shell": 500},
    "web-app": {"JavaScript": 3000, "CSS": 1000},
}


def fake_github(request: httpx.Request) -> httpx.Response:
    path = request.url.path
    if path == "/users/octocat/repos":
        return httpx.Response(200, json=REPOS)
    if path == "/users/ghost/repos":
        return httpx.Response(404, json={"message": "Not Found"})
    if path == "/users/busy/repos":
        return httpx.Response(403, json={"message": "rate limit"}, headers={"x-ratelimit-remaining": "0"})
    if path.startswith("/repos/octocat/") and path.endswith("/languages"):
        name = path.split("/")[3]
        return httpx.Response(200, json=LANGUAGES.get(name, {}))
    return httpx.Response(500)


@pytest.fixture(autouse=True)
def fake(monkeypatch):
    monkeypatch.setattr(github, "TRANSPORT", httpx.MockTransport(fake_github))


def post(username="octocat"):
    return client.post("/profile/github", json={"username": username})


def test_languages_are_shares_without_shell_or_forks():
    langs = post().json()["languages"]
    assert "Shell" not in langs and "Go" not in langs
    assert langs["Python"] == 0.69  # 9000 of 13000
    assert abs(sum(langs.values()) - 1) < 0.02


def test_skills_come_from_languages_and_topics_with_github_source():
    skills = {s["name"]: s for s in post().json()["skills"]}
    assert {"Python", "JavaScript", "FastAPI", "Docker", "React"} <= set(skills)
    assert "Go" not in skills
    assert all(s["sources"] == ["github"] and 0 < s["confidence"] <= 0.9 for s in skills.values())
    assert skills["Python"]["confidence"] > skills["React"]["confidence"]  # bigger share of the code


def test_repos_are_the_users_own_most_starred_first():
    repos = post().json()["repos"]
    assert [r["name"] for r in repos] == ["api-server", "web-app"]
    assert repos[0]["stars"] == 5 and repos[1]["description"] == ""


@pytest.mark.parametrize("given", ["octocat", "@octocat", "https://github.com/octocat/", "github.com/octocat"])
def test_username_forms(given):
    assert post(given).json()["username"] == "octocat"


def test_unknown_user_invalid_name_and_rate_limit():
    assert post("ghost").status_code == 404
    assert post("busy").status_code == 429
    assert post("not a name!").status_code == 400


def test_language_lookup_failure_falls_back_to_each_repos_main_language(monkeypatch):
    def handler(request):
        if request.url.path == "/users/octocat/repos":
            return httpx.Response(200, json=REPOS)
        return httpx.Response(500)

    monkeypatch.setattr(github, "TRANSPORT", httpx.MockTransport(handler))
    r = post()
    assert r.status_code == 200
    assert r.json()["languages"] == {"Python": 0.5, "JavaScript": 0.5}