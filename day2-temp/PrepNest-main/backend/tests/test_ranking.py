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


def test_skill_match_is_used():
    plan = plan_questions(Role.data_analyst, Level.senior, ["Statistics"], 5)
    assert any("your profile lists Statistics" in q.reason for q in plan.questions)