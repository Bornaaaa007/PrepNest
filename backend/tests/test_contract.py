"""Contract tests: every endpoint answers with the documented shape. Run: pytest (from backend/)."""
import io
import json

import pytest
from docx import Document
from fastapi.testclient import TestClient

from app.main import app
from app.schemas import AnswerResponse, CvProfile, GithubProfile, QuestionPlan, Report, SessionStartResponse

client = TestClient(app)
AUDIO = ("answer.webm", b"\x1aE\xdf\xa3fake-audio", "audio/webm")


def test_health():
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json()["ok"] is True


def test_cv_is_read():
    doc = Document()
    for line in ("Skills", "Python, React", "Projects", "Library Manager - a desktop app", "Education"):
        doc.add_paragraph(line)
    buf = io.BytesIO()
    doc.save(buf)
    r = client.post("/profile/cv", files={"file": ("cv.DOCX", buf.getvalue(), "application/octet-stream")})
    assert r.status_code == 200, r.text
    p = CvProfile(**r.json())
    assert {s.name for s in p.skills} == {"Python", "React"}
    assert [x.name for x in p.projects] == ["Library Manager"]


def test_cv_damaged_file_rejected():
    r = client.post("/profile/cv", files={"file": ("cv.pdf", b"data", "application/pdf")})
    assert r.status_code == 422


def test_cv_rejects_wrong_type_empty_and_big():
    assert client.post("/profile/cv", files={"file": ("cv.txt", b"x", "text/plain")}).status_code == 415
    assert client.post("/profile/cv", files={"file": ("cv.pdf", b"", "application/pdf")}).status_code == 400
    big = b"0" * (5 * 1024 * 1024 + 1)
    assert client.post("/profile/cv", files={"file": ("cv.pdf", big, "application/pdf")}).status_code == 413
    assert client.post("/profile/cv").status_code == 422


def test_github():
    r = client.post("/profile/github", json={"username": "octocat"})
    assert r.status_code == 200
    assert GithubProfile(**r.json()).username == "octocat"
    assert client.post("/profile/github", json={"username": ""}).status_code == 422


def test_question_plan():
    body = {"role": "Data Analyst", "level": "mid", "skills": ["SQL"], "num_questions": 4}
    r = client.post("/questions/plan", json=body)
    assert r.status_code == 200
    plan = QuestionPlan(**r.json())
    assert len(plan.questions) == 4 and all(q.reason for q in plan.questions)
    assert client.post("/questions/plan", json={**body, "role": "Chef"}).status_code == 422
    assert client.post("/questions/plan", json={**body, "num_questions": 99}).status_code == 422


def _start():
    r = client.post("/session/start", json={"user_id": "u1", "role": "Developer", "level": "junior", "language": "en"})
    assert r.status_code == 200, r.text
    return SessionStartResponse(**r.json())


def test_full_interview_loop():
    s = _start()
    assert s.question.id == "q1" and s.total_questions == 5
    done, i = False, 0
    while not done:
        r = client.post(
            f"/session/{s.session_id}/answer",
            files={"audio": AUDIO},
            data={"posture": json.dumps({"upright_pct": 70}), "language": "en", "question_index": i},
        )
        assert r.status_code == 200, r.text
        a = AnswerResponse(**r.json())
        assert a.posture.upright_pct == 70  # frontend's posture is echoed back
        done = a.done
        assert (a.next_question is None) == done
        i += 1
    assert i == 5
    r = client.post(f"/session/{s.session_id}/finish")
    assert r.status_code == 200
    rep = Report(**r.json())
    assert rep.session_id == s.session_id and len(rep.tips) == 3 and rep.stub


def test_answer_validation():
    sid = "abc"
    assert client.post(f"/session/{sid}/answer", files={"audio": ("a.webm", b"", "audio/webm")}).status_code == 400
    assert client.post(f"/session/{sid}/answer", files={"audio": AUDIO}, data={"posture": "not json"}).status_code == 422
    assert client.post(f"/session/{sid}/answer", files={"audio": AUDIO}, data={"posture": '{"upright_pct": 500}'}).status_code == 422
    assert client.post(f"/session/{sid}/answer", files={"audio": AUDIO}, data={"language": "fr"}).status_code == 422
    assert client.post(f"/session/{sid}/answer").status_code == 422


def test_score_uses_spec_rubric_and_scale():
    r = client.post("/session/x/answer", files={"audio": AUDIO})
    score = r.json()["score"]
    assert set(score) == {"content_correctness", "relevance", "completeness", "structure", "overall", "feedback", "better_answer"}
    assert all(0 <= score[k] <= 5 for k in ("content_correctness", "relevance", "completeness", "structure", "overall"))
    assert "wpm" in r.json()["speech_metrics"]


def test_question_types_and_sources_follow_erd():
    plan = client.post("/questions/plan", json={"role": "Developer", "level": "junior", "num_questions": 5}).json()
    assert {q["type"] for q in plan["questions"]} <= {"technical", "HR", "situational"}
    assert {q["source"] for q in plan["questions"]} <= {"bank", "cv", "github", "ai"}
    body = {"user_id": "u", "role": "IT", "level": "mid", "mode": "audio", "subtitles": False, "use_github_questions": True}
    assert client.post("/session/start", json=body).status_code == 200
    assert client.post("/session/start", json={**body, "mode": "hologram"}).status_code == 422
    assert client.post("/session/x/answer", files={"audio": AUDIO}).json()["score"]["better_answer"]


def test_get_report():
    r = client.get("/reports/xyz")
    assert r.status_code == 200
    assert Report(**r.json()).report_id == "xyz"


def test_cors_allows_frontend_and_vercel_preview_but_not_others():
    def preflight(origin):
        return client.options(
            "/session/start",
            headers={"Origin": origin, "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "content-type"},
        )

    assert preflight("http://localhost:5173").headers.get("access-control-allow-origin") == "http://localhost:5173"
    assert preflight("https://prep-nest-edu-git-feat-x-team.vercel.app").headers.get("access-control-allow-origin")
    assert "access-control-allow-origin" not in preflight("https://evil.example.com").headers


@pytest.mark.parametrize("path", ["/health", "/openapi.json", "/docs"])
def test_meta_routes(path):
    assert client.get(path).status_code == 200