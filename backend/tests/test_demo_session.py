"""Day 4 (Member 1): the pre-recorded demo interview (public/demo/session.json, built by build_demo_session.py)
must stay valid against the API schemas and consistent with itself, or offline demo mode breaks silently."""
import json
from pathlib import Path

from app.schemas import AnswerResponse, Report

PATH = Path(__file__).resolve().parents[2] / "public" / "demo" / "session.json"
bundle = json.loads(PATH.read_text(encoding="utf-8"))


def test_answers_and_report_match_the_schemas():
    answers = [AnswerResponse.model_validate(a) for a in bundle["answers"]]
    report = Report.model_validate(bundle["report"])
    assert len(answers) == len(bundle["questions"]) == len(report.answers) == bundle["start"]["total_questions"]
    assert report.stub is True  # the page must label it as demo data


def test_questions_line_up_across_the_bundle():
    ids = [q["id"] for q in bundle["questions"]]
    assert len(set(ids)) == len(ids)
    assert [a["question_id"] for a in bundle["answers"]] == ids
    assert [a["question"]["id"] for a in bundle["report"]["answers"]] == ids
    assert bundle["start"]["question"]["id"] == ids[0]
    for i, a in enumerate(bundle["answers"]):
        last = i == len(ids) - 1
        assert a["done"] is last
        assert (a["next_question"] is None) if last else (a["next_question"]["id"] == ids[i + 1])


def test_app_question_shape_has_what_the_room_reads():
    for q in bundle["questions"]:
        assert q["id"].startswith("bank_") and q["kind"] and q["en"] and q["bn"] and "reason" in q
