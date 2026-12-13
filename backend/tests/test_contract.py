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

def _custom_questions(n):
    return [
        {"id": f"c{i}", "text": f"Custom question {i}?", "type": "technical", "difficulty": 2, "source": "local", "reason": "r"}
        for i in range(n)
    ]


def test_session_serves_the_frontend_question_list_and_ends_with_done():
    body = {"user_id": "u", "role": "Developer", "level": "junior", "minutes": 15, "questions": _custom_questions(6)}
    s = SessionStartResponse(**client.post("/session/start", json=body).json())
    assert s.total_questions == 6 and s.question.id == "c0"
    seen = []
    for i in range(6):
        skip = i == 2  # a skipped answer needs no audio and still advances
        r = client.post(f"/session/{s.session_id}/answer", data={"skipped": "true"} if skip else {}, files=None if skip else {"audio": AUDIO})
        assert r.status_code == 200, r.text
        a = AnswerResponse(**r.json())
        assert a.question_id == f"c{i}"
        assert a.done == (i == 5)
        assert (a.next_question.id if a.next_question else None) == (f"c{i + 1}" if i < 5 else None)
        if skip:
            assert a.transcript == "" and a.score.overall == 0
        seen.append(a.question_id)
    assert seen == [f"c{i}" for i in range(6)]
    assert client.post(f"/session/{s.session_id}/answer", files={"audio": AUDIO}).status_code == 409  # already done
    rep = Report(**client.post(f"/session/{s.session_id}/finish").json())
    assert [a.question.id for a in rep.answers] == seen


def test_session_start_rejects_empty_question_list_and_missing_audio():
    base = {"user_id": "u", "role": "Developer", "level": "junior"}
    assert client.post("/session/start", json={**base, "questions": []}).status_code == 422
    s = client.post("/session/start", json={**base, "questions": _custom_questions(2)}).json()
    assert client.post(f"/session/{s['session_id']}/answer").status_code == 422  # no audio and not skipped


def test_report_is_built_from_the_real_session_answers():
    body = {"user_id": "u9", "role": "Developer", "level": "junior", "minutes": 10, "questions": _custom_questions(4)}
    s = client.post("/session/start", json=body).json()
    sid = s["session_id"]
    client.post(f"/session/{sid}/answer", files={"audio": AUDIO})              # answered
    client.post(f"/session/{sid}/answer", data={"skipped": "true"})            # skipped
    client.post(f"/session/{sid}/answer", files={"audio": AUDIO})              # answered; the 4th is never answered
    client.post(f"/session/{sid}/finish")
    rep = Report(**client.get(f"/reports/{sid}").json())
    assert rep.user_id == "u9" and rep.session_id == sid
    assert [a.question.id for a in rep.answers] == ["c0", "c1", "c2", "c3"]  # the session's own questions, in order
    assert [bool(a.transcript) for a in rep.answers] == [True, False, True, False]  # skipped and unanswered stay empty
    assert rep.answers[1].score.overall == 0 and rep.answers[3].score.overall == 0
    assert rep.overall == round((3.5 + 0 + 3.5 + 0) / 4 * 20)  # skipped counts as 0
    assert rep.delivery.words == sum(a.speech_metrics.word_count for a in rep.answers) > 0  # totals come from the two answers
    assert rep.delivery.fillers == sum(a.speech_metrics.filler_count for a in rep.answers)
    assert rep.created_at != rep.finished_at
