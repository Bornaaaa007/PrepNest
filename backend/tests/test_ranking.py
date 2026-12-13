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
    everything = [str(i) for i in range(1, 484)]
    assert len(plan_questions(Role.ai_ml, Level.junior, [], 10, everything).questions) == 10