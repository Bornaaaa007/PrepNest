"""Ranking v2 (Member 2, Day 4): all 5 roles, difficulty progression, the "why this question" line."""
import pytest

from app.schemas import Level, Question, QuestionSource, QuestionType, Role
from app.services import ranking, sessions
from app.services.ranking import (
    ADAPT_DOWN, ADAPT_SAME, ADAPT_UP, STAGE_EASY, STAGE_HARD, next_target, pick_next, plan_questions, with_stage,
)
from app.services.store import Session


@pytest.mark.parametrize("role", list(Role))
@pytest.mark.parametrize("level", list(Level))
def test_every_role_and_level_goes_from_easy_to_hard(role, level):
    for _ in range(5):  # the pick has some randomness
        qs = plan_questions(role, level, ["Python"], 7).questions
        diffs = [q.difficulty for q in qs]
        assert len(qs) == 7 and len({q.id for q in qs}) == 7
        assert diffs == sorted(diffs), diffs


@pytest.mark.parametrize("role", list(Role))
@pytest.mark.parametrize("level", list(Level))
def test_every_question_has_a_why_line(role, level):
    for q in plan_questions(role, level, [], 7).questions:
        assert len(q.reason) > 20


def test_stage_sentence_only_when_difficulty_differs():
    qs = plan_questions(Role.developer, Level.junior, [], 7).questions
    assert qs[0].reason.endswith(STAGE_EASY)
    assert qs[-1].reason.endswith(STAGE_HARD)


def test_product_manager_gets_more_situational_questions():
    for _ in range(10):
        pm = [q.type for q in plan_questions(Role.product_manager, Level.mid, [], 7).questions]
        dev = [q.type for q in plan_questions(Role.developer, Level.mid, [], 7).questions]
        assert pm.count(QuestionType.situational) >= 2 and dev.count(QuestionType.situational) == 1


def test_short_interviews_keep_one_situational_question():
    qs = plan_questions(Role.product_manager, Level.senior, [], 4).questions
    assert [q.type for q in qs].count(QuestionType.situational) == 1


def test_a_small_group_borrows_from_the_nearest_level(monkeypatch):
    bank = [r for r in ranking.load_bank() if not (r["role"] == "Product Manager" and r["level"] == "senior")]
    bank += [r for r in ranking.load_bank() if r["role"] == "Product Manager" and r["level"] == "senior"][:3]
    monkeypatch.setattr(ranking, "load_bank", lambda: bank)
    assert len(plan_questions(Role.product_manager, Level.senior, [], 6).questions) == 6


def test_next_target_rules():
    assert next_target(2, 4.0) == (3, ADAPT_UP)
    assert next_target(2, 3.5) == (3, ADAPT_UP)
    assert next_target(2, 3.0) == (2, ADAPT_SAME)
    assert next_target(2, 1.9) == (1, ADAPT_DOWN)
    assert next_target(5, 5.0)[0] == 5 and next_target(1, 0.0)[0] == 1  # stays inside 1 to 5


def test_pick_next_takes_the_closest_difficulty_then_the_earlier_slot():
    waiting = [(3, 1), (4, 2), (5, 2), (6, 3)]
    assert pick_next(waiting, 3) == 6 and pick_next(waiting, 2) == 4 and pick_next(waiting, 1) == 3


def test_with_stage_replaces_the_old_sentence():
    once = with_stage("Chosen because your profile lists Python.", STAGE_EASY)
    twice = with_stage(once, ADAPT_UP)
    assert twice == f"Chosen because your profile lists Python. {ADAPT_UP}"


# ---------- the interview itself

def _bank_question(difficulty: int, skip: set[str]) -> Question:
    row = next(r for r in ranking.load_bank() if r["role"] == "Developer" and r["level"] == "junior"
               and int(r["difficulty"]) == difficulty and r["bank_question_id"] not in skip)
    skip.add(row["bank_question_id"])
    return Question(id=f"bank_{row['bank_question_id']}", text=row["text"], type=row["category"], difficulty=2,
                    source=QuestionSource.bank, reason="Chosen because your profile lists Python.")


def _session(difficulties: list[int]) -> Session:
    skip: set[str] = set()
    qs = [_bank_question(d, skip) for d in difficulties]
    return Session(id="s1", user_id="u1", role=Role.developer, level=Level.junior, language="en", questions=qs)


def test_good_answer_brings_a_harder_question_forward():
    sess = _session([1, 1, 1, 2, 2])
    asked_before = {q.id for q in sess.questions}
    sessions._adapt_next(sess, 0, sess.questions[0], 4.2)
    assert ranking.bank_row(sess.questions[1].id)["difficulty"] == "2"
    assert sess.questions[1].reason.endswith(ADAPT_UP)
    assert {q.id for q in sess.questions} == asked_before and sess.total == 5  # nothing lost, nothing repeated


def test_weak_answer_keeps_or_brings_an_easier_question():
    sess = _session([2, 2, 1, 2, 2])
    sessions._adapt_next(sess, 0, sess.questions[0], 1.0)
    assert ranking.bank_row(sess.questions[1].id)["difficulty"] == "1"
    assert sess.questions[1].reason.endswith(ADAPT_DOWN)


def test_fair_answer_keeps_the_level():
    sess = _session([2, 1, 2, 2])
    sessions._adapt_next(sess, 0, sess.questions[0], 2.8)
    assert ranking.bank_row(sess.questions[1].id)["difficulty"] == "2"


def test_a_non_bank_next_question_is_never_moved():
    sess = _session([1, 1, 2, 2])
    own = Question(id="cvproj", text="Tell me about your project?", type="technical", difficulty=2,
                   source=QuestionSource.cv, reason="From your CV.")
    sess.questions[1] = own
    before = [q.id for q in sess.questions]
    sessions._adapt_next(sess, 0, sess.questions[0], 5.0)
    assert [q.id for q in sess.questions] == before


def test_unknown_ids_and_the_last_question_do_nothing():
    sess = _session([1, 2])
    before = [q.id for q in sess.questions]
    sessions._adapt_next(sess, 1, sess.questions[1], 5.0)  # last question
    sess.questions[0] = sess.questions[0].model_copy(update={"id": "bank_999999"})
    sessions._adapt_next(sess, 0, sess.questions[0], 5.0)  # not in the bank
    assert [q.id for q in sess.questions][1:] == before[1:]


def test_start_fills_in_the_real_difficulty_of_bank_questions():
    q = _bank_question(2, set())
    out = sessions._enrich([q])[0]
    assert out.difficulty == int(ranking.bank_row(q.id)["difficulty"]) and out.skill
