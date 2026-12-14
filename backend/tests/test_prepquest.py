"""PrepQuest: the problem list CSV, the endpoints and the "Practice next" picks. No network, no Supabase.

The progress endpoints are tested with a fake login check and a fake store in the shape Member 1 builds
(services/auth.py current_user_id, services/prepquest_store.py list_solved/mark_solved/unmark_solved).
"""
import pytest
from fastapi.testclient import TestClient

from app import stubs
from app.main import app
from app.routers import prepquest as router_mod
from app.schemas import Level, Role
from app.services import prepquest

client = TestClient(app)


# ---------- the CSV


def test_csv_follows_the_contract():
    assert prepquest.validate(prepquest.all_problems()) == []


def test_about_thirty_per_level():
    c = prepquest.counts([])
    for level in ("easy", "medium", "hard"):
        assert 30 <= c[level]["total"] <= 35, (level, c[level])


def test_sql_problems_suit_data_analysts():
    sql = prepquest.filter_problems(topic="sql")
    assert len(sql) >= 6
    assert {p["difficulty"] for p in sql} == {"easy", "medium", "hard"}
    assert all("Data Analyst" in p["suggested_roles"] for p in sql)


def test_links_only_no_problem_text():
    for p in prepquest.all_problems():
        assert set(p) == {"id", "title", "url", "platform", "difficulty", "topics", "suggested_roles", "companies", "source"}
        assert len(p["title"]) < 80


def test_validate_catches_bad_rows():
    bad = dict(prepquest.all_problems()[0])
    bad.update(url="https://evil.example.com/problems/two-sum/", difficulty="tricky", topics=["dp"])
    errors = prepquest.validate([bad, bad])
    assert any("duplicate" in e for e in errors)
    assert any("url" in e for e in errors)
    assert any("difficulty" in e for e in errors)
    assert any("topics" in e for e in errors)


# ---------- GET /prepquest/problems


def test_problems_all():
    r = client.get("/prepquest/problems")
    assert r.status_code == 200
    body = r.json()
    assert body["count"] == len(body["problems"]) == len(prepquest.all_problems())
    assert set(body["topics"]) <= set(prepquest.TOPICS)
    two_sum = next(p for p in body["problems"] if p["id"] == "lc-two-sum")
    assert two_sum["topics"] == ["arrays", "hashing"]
    assert two_sum["companies"] == []


def test_problems_filters_combine():
    r = client.get("/prepquest/problems", params={"difficulty": "medium", "topic": "sql", "role": "Data Analyst"})
    assert r.status_code == 200
    body = r.json()
    assert body["count"] >= 1
    for p in body["problems"]:
        assert p["difficulty"] == "medium" and "sql" in p["topics"] and "Data Analyst" in p["suggested_roles"]


def test_problems_bad_filters_are_422():
    assert client.get("/prepquest/problems", params={"difficulty": "tricky"}).status_code == 422
    assert client.get("/prepquest/problems", params={"topic": "dp"}).status_code == 422
    assert client.get("/prepquest/problems", params={"role": "Chef"}).status_code == 422


# ---------- progress


class FakeStore:
    """Same three functions as Member 1's services/prepquest_store.py, kept in memory."""

    def __init__(self):
        self.rows: dict[str, dict[str, str]] = {}
        self.down = False

    async def list_solved(self, user_id):
        if self.down:
            raise RuntimeError("supabase down")
        mine = self.rows.get(user_id, {})
        return [{"problem_id": k, "solved_at": v} for k, v in sorted(mine.items(), key=lambda kv: kv[1], reverse=True)]

    async def mark_solved(self, user_id, problem_id):
        if self.down:
            raise RuntimeError("supabase down")
        self.rows.setdefault(user_id, {}).setdefault(problem_id, f"2026-12-14T09:{len(self.rows.get(user_id, {})):02d}:00Z")

    async def unmark_solved(self, user_id, problem_id):
        if self.down:
            raise RuntimeError("supabase down")
        self.rows.get(user_id, {}).pop(problem_id, None)


@pytest.fixture
def store(monkeypatch):
    fake = FakeStore()
    monkeypatch.setattr(router_mod, "prepquest_store", fake)
    app.dependency_overrides[router_mod.current_user_id] = lambda: "user-a"
    yield fake
    app.dependency_overrides.pop(router_mod.current_user_id, None)


def test_tick_untick_and_counts(store):
    r = client.post("/prepquest/progress", json={"problem_id": "lc-two-sum", "solved": True})
    assert r.status_code == 200, r.text
    body = r.json()
    assert [s["problem_id"] for s in body["solved"]] == ["lc-two-sum"]
    assert body["counts"]["easy"]["solved"] == 1
    assert body["counts"]["easy"]["total"] == prepquest.counts([])["easy"]["total"]

    # ticking twice is fine
    assert client.post("/prepquest/progress", json={"problem_id": "lc-two-sum"}).status_code == 200
    client.post("/prepquest/progress", json={"problem_id": "lc-trapping-rain-water", "solved": True})
    body = client.get("/prepquest/progress").json()
    assert {s["problem_id"] for s in body["solved"]} == {"lc-two-sum", "lc-trapping-rain-water"}
    assert body["counts"]["hard"]["solved"] == 1

    # untick, and untick again
    for _ in range(2):
        r = client.post("/prepquest/progress", json={"problem_id": "lc-two-sum", "solved": False})
        assert r.status_code == 200
    assert [s["problem_id"] for s in r.json()["solved"]] == ["lc-trapping-rain-water"]


def test_users_see_only_their_own_ticks(store):
    client.post("/prepquest/progress", json={"problem_id": "lc-two-sum", "solved": True})
    app.dependency_overrides[router_mod.current_user_id] = lambda: "user-b"
    assert client.get("/prepquest/progress").json()["solved"] == []


def test_unknown_problem_is_404(store):
    r = client.post("/prepquest/progress", json={"problem_id": "lc-not-a-problem", "solved": True})
    assert r.status_code == 404
    assert store.rows == {}


def test_ids_removed_from_the_csv_are_ignored(store):
    store.rows["user-a"] = {"lc-old-problem": "2026-12-01T00:00:00Z", "lc-two-sum": "2026-12-02T00:00:00Z"}
    body = client.get("/prepquest/progress").json()
    assert [s["problem_id"] for s in body["solved"]] == ["lc-two-sum"]


def test_supabase_down_is_503(store):
    store.down = True
    assert client.get("/prepquest/progress").status_code == 503
    assert client.post("/prepquest/progress", json={"problem_id": "lc-two-sum"}).status_code == 503


def test_user_id_in_body_is_ignored(store):
    client.post("/prepquest/progress", json={"problem_id": "lc-two-sum", "solved": True, "user_id": "user-b"})
    assert list(store.rows) == ["user-a"]


# ---------- "Practice next"


def _report(role="Developer", level="junior", answers=()):
    """The stub report with chosen (skill, score) answers."""
    r = stubs.stub_report("rep-1").model_copy(deep=True)
    r.role, r.level = Role(role), Level(level)
    base = r.answers[0]
    new = []
    for skill, score in answers:
        a = base.model_copy(deep=True)
        a.question.skill = skill
        a.score.overall = score
        new.append(a)
    r.answers = new
    return r


@pytest.mark.parametrize(
    "skill,topics",
    [
        ("Linked lists", ["linked-list"]),
        ("Trees; Binary search trees", ["trees"]),
        ("Binary search", ["binary-search"]),
        ("SQL", ["sql"]),
        ("Window functions", ["sql"]),
        ("Hash maps", ["hashing"]),
        ("Stacks; Queues", ["stack"]),
        ("Dynamic programming", ["dynamic-programming"]),
        ("Career goals", []),
        (None, []),
    ],
)
def test_skill_to_topics(skill, topics):
    assert prepquest.topics_for_skill(skill) == topics


def test_recommend_picks_weak_topics_first():
    rep = _report(answers=[("Linked lists", 1.5), ("SQL", 2.5), ("Python", 1.0), ("Trees", 4.5)])
    out = prepquest.recommend(rep)
    assert out["based_on"] == "weak_answers"
    assert out["weak_topics"] == ["linked-list", "sql"]  # weakest first; strong Trees and unmapped Python left out
    picks = out["problems"]
    assert 1 <= len(picks) <= 5
    assert len({p["id"] for p in picks}) == len(picks)
    assert "linked-list" in picks[0]["topics"] and "1.5" in picks[0]["reason"]
    assert any("sql" in p["topics"] for p in picks)  # round robin: the second weak area gets a pick too
    assert picks[0]["difficulty"] == "easy"  # junior starts easy


def test_recommend_senior_gets_harder_problems():
    out = prepquest.recommend(_report(level="senior", answers=[("Graphs", 1.0)]))
    assert out["problems"][0]["difficulty"] == "medium"
    assert all("graphs" in p["topics"] for p in out["problems"])


def test_recommend_falls_back_to_role_basics():
    out = prepquest.recommend(_report(role="Data Analyst", answers=[("Python", 4.0)]))
    assert out["based_on"] == "role"
    assert out["weak_topics"] == []
    assert out["problems"] and all("sql" in p["topics"] for p in out["problems"])


def test_recommend_endpoint_stub_report():
    r = client.get("/prepquest/recommend", params={"report_id": "demo"})
    assert r.status_code == 200, r.text
    body = r.json()
    assert 1 <= len(body["problems"]) <= 5
    for p in body["problems"]:
        assert p["reason"] and p["url"].startswith("https://")


def test_recommend_endpoint_unknown_report_live(monkeypatch):
    monkeypatch.setattr(router_mod.config, "MODE", "live")
    assert client.get("/prepquest/recommend", params={"report_id": "nope"}).status_code == 404


# ---------- end to end with Member 1's real auth.py and prepquest_store.py (Supabase faked)


def test_progress_end_to_end_with_real_helpers(monkeypatch):
    import httpx

    from app import config
    from app.services import auth, prepquest_store
    from tests.test_prepquest_store import UID, FakeSupabase

    fake = FakeSupabase()
    monkeypatch.setattr(config, "SUPABASE_URL", "https://x.supabase.co")
    monkeypatch.setattr(config, "SUPABASE_SERVICE_ROLE_KEY", "service-key")
    monkeypatch.setattr(prepquest_store, "_transport", httpx.MockTransport(fake))
    monkeypatch.setattr(auth, "_transport", httpx.MockTransport(fake))
    monkeypatch.setattr(auth, "_cache", {})
    monkeypatch.setattr(router_mod, "prepquest_store", prepquest_store)
    assert router_mod.current_user_id is auth.current_user_id

    good = {"Authorization": "Bearer good-token"}
    r = client.post("/prepquest/progress", json={"problem_id": "lc-two-sum", "solved": True}, headers=good)
    assert r.status_code == 200, r.text
    assert [s["problem_id"] for s in r.json()["solved"]] == ["lc-two-sum"]
    assert fake.rows[0]["user_id"] == UID
    assert client.get("/prepquest/progress", headers=good).json()["counts"]["easy"]["solved"] == 1

    r = client.post("/prepquest/progress", json={"problem_id": "lc-two-sum", "solved": False}, headers=good)
    assert r.json()["solved"] == []

    assert client.get("/prepquest/progress").status_code == 401
    assert client.get("/prepquest/progress", headers={"Authorization": "Bearer made-up"}).status_code == 401
    fake.down = True
    assert client.post("/prepquest/progress", json={"problem_id": "lc-two-sum"}, headers=good).status_code == 503
