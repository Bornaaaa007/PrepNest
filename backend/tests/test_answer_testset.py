"""The 20-answer test set (Member 2, Day 4): keyword scores must make sense.

good answers score high, weak ones in the middle or low, off-topic ones near zero, and Bangla answers
(Bangla script with English terms) are scored on the same scale. The answers and their allowed ranges are in
tests/data/answer_testset.csv.
"""
import csv
from pathlib import Path

import pytest

from app.data import score_answer as sa

CSV = Path(__file__).parent / "data" / "answer_testset.csv"
CASES = list(csv.DictReader(CSV.open(encoding="utf-8-sig")))


@pytest.fixture(scope="module")
def scored():
    sa.load_aliases()
    rows = sa.load_keywords()
    return {c["id"]: sa.score(c["transcript"], rows[int(c["question_id"])]) for c in CASES}


def test_the_set_has_20_answers_of_every_kind():
    assert len(CASES) == 20
    kinds = {c["kind"] for c in CASES}
    assert {"good", "weak", "off_topic"} <= kinds and any(k.startswith("bangla") for k in kinds)
    assert sum(c["language"] == "bn" for c in CASES) == 5


@pytest.mark.parametrize("case", CASES, ids=lambda c: f"{c['id']}-{c['kind']}-q{c['question_id']}")
def test_score_is_in_the_expected_range(case, scored):
    s = scored[case["id"]]["score"]
    assert float(case["min_score"]) <= s <= float(case["max_score"]), f"{case['kind']} answer scored {s}"


def test_good_beats_weak_beats_off_topic(scored):
    avg = lambda kind: sum(scored[c["id"]]["score"] for c in CASES if c["kind"] == kind) / sum(c["kind"] == kind for c in CASES)  # noqa: E731
    assert avg("good") - avg("weak") >= 25
    assert avg("weak") - avg("off_topic") >= 10
    assert avg("bangla_good") - avg("bangla_weak") >= 25


def test_off_topic_answers_find_no_core_keyword(scored):
    for c in CASES:
        if "off_topic" in c["kind"]:
            assert scored[c["id"]]["core_hits"] == 0, c["transcript"]


def test_english_word_is_not_fuzzy_matched_to_a_different_word():
    # regression: "loves" used to match the keyword "leaves" through the Bangla sound-alike rule
    from app.services import keywords_bn as kb

    assert not kb.match_keyword("my brother loves football", "leaves")["found"]
    assert kb.match_keyword("we use a databse for storage", "database")["found"]  # a typo still matches
