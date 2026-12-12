"""Checks that the question bank CSV is present and usable."""
import csv
from pathlib import Path

from app.schemas import Level, QuestionType, Role

CSV_PATH = Path(__file__).resolve().parents[1] / "app" / "data" / "interview_bank_questions.csv"


def load_rows():
    with CSV_PATH.open(encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def test_bank_has_all_questions():
    assert len(load_rows()) == 483


def test_bank_values_match_api_contract():
    roles = {r.value for r in Role}
    levels = {level.value for level in Level}
    types = {t.value for t in QuestionType}

    for row in load_rows():
        assert row["role"] in roles
        assert row["level"] in levels
        assert row["category"] in types
        assert 1 <= int(row["difficulty"]) <= 5
        assert row["text"].strip()