"""Organization question sets: a question that is not in the built-in keyword file is scored from the keywords
that came with it, using the same scorer as the built-in questions."""
from fastapi.testclient import TestClient

from app.main import app
from app.schemas import KeywordRow, Question, QuestionSource, QuestionType
from app.services import scoring

KW = KeywordRow(
    core_keywords="index~indexes | b tree~btree | faster lookup~speeds up queries",
    support_keywords="primary key | trade off~slower writes",
    negative_keywords="indexes make writes faster",
    required_core=2,
)
GOOD = "An index is a B tree structure that gives faster lookup, with slower writes as a trade off."
WRONG = "An index helps, and indexes make writes faster."


def _q(qid="org_o_abc_1", source=QuestionSource.local, keywords=KW):
    return Question(id=qid, text="What is a database index?", type=QuestionType.technical, difficulty=2,
                    source=source, reason="", model_answer="An index speeds up reads.", keywords=keywords)


def test_org_question_is_scored_from_its_own_keywords():
    s = scoring.rubric_score(_q(), GOOD)
    assert s is not None
    assert s.content_correctness >= 4 and s.relevance == 5
    assert s.better_answer == "An index speeds up reads."


def test_wrong_claim_loses_points():
    good, wrong = scoring.rubric_score(_q(), GOOD), scoring.rubric_score(_q(), GOOD + " " + WRONG)
    assert wrong.content_correctness < good.content_correctness
    assert "indexes make writes faster" in wrong.feedback


def test_off_topic_answer_scores_low():
    s = scoring.rubric_score(_q(), "I like football and cooking.")
    assert s is not None and s.content_correctness == 0


def test_no_keywords_and_not_in_file_means_no_score():
    assert scoring.rubric_score(_q(keywords=None), GOOD) is None


def test_built_in_file_wins_for_bank_questions():
    plain = scoring.rubric_score(_q("bank_1", QuestionSource.bank, keywords=None), "career growth in the team role")
    supplied = scoring.rubric_score(_q("bank_1", QuestionSource.bank), "career growth in the team role")
    assert plain is not None and supplied == plain


def test_question_schema_accepts_keywords_on_session_start():
    body = {"user_id": "u1", "role": "Developer", "level": "junior", "questions": [_q().model_dump(mode="json")]}
    r = TestClient(app).post("/session/start", json=body)
    assert r.status_code == 200 and r.json()["question"]["id"] == "org_o_abc_1"


def test_score_endpoint_takes_keywords_for_org_ids():
    r = TestClient(app).post("/score", json={"answers": [
        {"question_id": "org_o_abc_1", "transcript": GOOD, "keywords": KW.model_dump()},
        {"question_id": "org_o_abc_2", "transcript": GOOD},  # no keywords, not in the file: left out
    ]})
    assert r.status_code == 200
    res = r.json()["results"]
    assert [x["question_id"] for x in res] == ["org_o_abc_1"] and res[0]["score"] >= 70
