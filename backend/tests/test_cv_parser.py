"""Checks the CV parser: aliases, confidence, years of experience, projects, education, role."""
import io
from datetime import date

from docx import Document
from fastapi.testclient import TestClient

from app.main import app
from app.schemas import CvProfile, Role
from app.services import cv_parser as cv

CV = """Rahim Uddin
Experience
Software Engineer Intern, ABC Ltd   Jan 2024 - Jun 2024
Junior Developer, XYZ   2022 - Present
Projects
PrepNest - AI mock interview platform
- Built the API with FastAPI and the UI with React
Library Manager | Java, MySQL
Education
BSc in Computer Science and Engineering, BUET 2018-2022
Skills
Python, React, SQL, Postgres, JS, ML, REST APIs
"""


def names(text):
    return [n for n, _ in cv.skill_confidences(text)]


def test_aliases_map_to_the_real_skill_name():
    found = names(CV)
    for expected in ("PostgreSQL", "JavaScript", "Machine learning", "REST API"):
        assert expected in found
    assert "Postgres" not in found and "JS" not in found


def test_confidence_is_higher_for_skills_listed_and_used():
    conf = dict(cv.skill_confidences(CV))
    assert conf["React"] > conf["Python"]  # React: Skills section + a project. Python: Skills section only
    assert all(0 < c <= 0.95 for c in conf.values())


def test_a_skill_mentioned_once_is_not_overconfident():
    assert dict(cv.skill_confidences("I once used Docker."))["Docker"] == 0.5


def test_years_from_date_ranges_overlap_counts_once():
    today = date(2026, 12, 1)
    assert cv.years_from_dates("Jan 2024 - Jun 2024", today) == 0.5
    assert cv.years_from_dates("2022 - Present", today) == (12 * 4 + 12) / 12  # Jan 2022 .. Dec 2026
    both = cv.years_from_dates("Jan 2023 - Dec 2023\nJun 2023 - Dec 2024", today)
    assert both == 2.0  # Jan 2023 .. Dec 2024, not 3 years


def test_education_dates_are_not_counted_as_experience():
    text = "Education\nBSc in CSE 2018 - 2022\nExperience\nDeveloper, ABC Jan 2023 - Dec 2023"
    assert cv.find_years(text) == 1.0


def test_stated_years_are_used_when_there_are_no_dates():
    assert cv.find_years("Backend developer with 3 years of experience in Python") == 3.0
    assert cv.find_years("Fresh graduate") == 0.0


def test_projects_have_summary_and_tech():
    projects = {p["name"]: p for p in cv.find_project_details(CV)}
    assert set(projects) == {"PrepNest", "Library Manager"}
    assert "AI mock interview platform" in projects["PrepNest"]["summary"]
    assert {"FastAPI", "React"} <= set(projects["PrepNest"]["tech"])
    assert {"Java", "MySQL"} <= set(projects["Library Manager"]["tech"])


def test_find_projects_still_returns_names_and_falls_back_to_roles():
    assert cv.find_projects(CV) == ["PrepNest", "Library Manager"]
    assert cv.find_projects("Organizing Secretary\nGeneral Member") == ["Organizing Secretary", "General Member"]


def test_education_and_role():
    assert cv.find_education(CV).startswith("BSc in Computer Science")
    assert cv.detect_role(["Python", "SQL", "Pandas", "Excel"]) == Role.data_analyst
    assert cv.detect_role(["Python", "PyTorch", "Machine learning"]) == Role.ai_ml
    assert cv.detect_role(["React", "Node.js", "Git"]) == Role.developer
    assert cv.detect_role([]) is None


def test_cv_endpoint_returns_the_full_profile():
    doc = Document()
    for line in CV.splitlines():
        doc.add_paragraph(line)
    buf = io.BytesIO()
    doc.save(buf)
    r = TestClient(app).post("/profile/cv", files={"file": ("cv.docx", buf.getvalue())})
    assert r.status_code == 200, r.text
    profile = CvProfile(**r.json())
    skills = {s.name: s.confidence for s in profile.skills}
    assert skills["React"] > skills["Python"] > 0.5  # React: listed and used in a project
    assert "PostgreSQL" in skills and "JavaScript" in skills  # from the aliases Postgres and JS
    assert profile.years_of_experience > 1
    assert [p.name for p in profile.projects] == ["PrepNest", "Library Manager"]
    assert profile.education.startswith("BSc")
    assert profile.detected_role == Role.developer