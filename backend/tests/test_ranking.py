"""Checks the question ranking."""
import pytest

from app.schemas import Level, Role
from app.services.ranking import plan_questions


@pytest.mark.parametrize("role", list(Role))
@pytest.mark.parametrize("level", list(Level))
def test_every_role_and_level_gets_unique_questions(role, level):
    plan = plan_questions(role, level, [], 10)
    assert len(plan.questions) == 10
    assert len({q.id for q in plan.questions}) == 10


def test_asked_questions_are_not_repeated():
    asked = []
    for _ in range(4):
        plan = plan_questions(Role.ai_ml, Level.junior, ["Python"], 5, asked)
        ids = [q.id for q in plan.questions]
        assert not set(ids) & set(asked)
        asked += ids


def test_still_fills_when_everything_was_asked():
    everything = [str(i) for i in range(1, 578)]
    assert len(plan_questions(Role.ai_ml, Level.junior, [], 10, everything).questions) == 10

# ---------- skill matching (TF-IDF)

from app.services import ranking  # noqa: E402


def plan(role, level, skills, n=5):
    return plan_questions(role, level, skills, n).questions


def test_profile_skills_decide_which_questions_come_first():
    for _ in range(20):  # the order has some randomness, so repeat
        python = {q.skill for q in plan(Role.developer, Level.junior, ["Python", "SQL"])}
        assert {"Python", "SQL"} <= python


def test_different_skills_give_different_plans():
    # A plan has only a few slots and the bank has few questions per skill, so spare slots may hold other topics.
    # What must hold: each skill gets its own question, and the reasons only name the skill that was asked for.
    for _ in range(20):
        java = plan(Role.developer, Level.junior, ["Java"])
        css = plan(Role.developer, Level.junior, ["CSS"])
        assert "Java" in {q.skill for q in java} and "CSS" in {q.skill for q in css}
        assert not any("Java" in q.reason for q in css)
        assert not any("CSS" in q.reason for q in java)


def test_a_tool_finds_the_concept_it_belongs_to():
    # The bank has no PostgreSQL tag, but it has SQL and Databases questions.
    for _ in range(20):
        questions = plan(Role.developer, Level.junior, ["PostgreSQL"])
        hit = [q for q in questions if q.skill in ("SQL", "Databases")]
        assert hit and "PostgreSQL" in hit[0].reason


def test_reason_names_only_skills_from_the_profile():
    for q in plan(Role.developer, Level.junior, ["Python"], 7):
        if q.reason.startswith("Chosen because"):
            assert "Python" in q.reason
        else:
            assert "your profile" not in q.reason


def test_unknown_skill_changes_nothing_and_still_fills_the_plan():
    questions = plan(Role.ai_ml, Level.mid, ["Zzyzx"], 6)
    assert len(questions) == 6
    assert not any(q.reason.startswith("Chosen because") for q in questions)


def test_questions_always_match_role_and_level():
    bank = {r["bank_question_id"]: r for r in ranking.load_bank()}
    for role in Role:
        for level in Level:
            for q in plan(role, level, ["Python", "SQL"], 5):
                assert bank[q.id]["role"] == role.value and bank[q.id]["level"] == level.value


def test_tfidf_basics():
    assert ranking.tokens("REST APIs") == ["rest", "api", "rest api"]
    assert abs(sum(x * x for x in ranking.query_vector(["Python", "SQL"]).values()) - 1) < 1e-9
    assert ranking.query_vector(["Zzyzx"]) == {}
    row = next(r for r in ranking.load_bank() if r["skills"].startswith("Python"))
    assert ranking.cosine(ranking.query_vector(["Python"]), row) > ranking.cosine(ranking.query_vector(["Java"]), row)