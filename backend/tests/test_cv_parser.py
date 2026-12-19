"""Checks CV parsing: skills, experience, education gaps, projects and role."""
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
    return [name for name, _ in cv.skill_confidences(text)]


def test_aliases_map_to_the_real_skill_name():
    found = names(CV)
    for expected in ("PostgreSQL", "JavaScript", "Machine learning", "REST API"):
        assert expected in found
    assert "Postgres" not in found and "JS" not in found


def test_confidence_is_higher_for_skills_listed_and_used():
    conf = dict(cv.skill_confidences(CV))
    assert conf["React"] > conf["Python"]
    assert all(0 < value <= 0.95 for value in conf.values())


def test_a_skill_mentioned_once_is_not_overconfident():
    assert dict(cv.skill_confidences("I once used Docker."))["Docker"] == 0.5


def test_years_from_date_ranges_overlap_counts_once():
    today = date(2026, 12, 1)
    assert cv.years_from_dates("Jan 2024 - Jun 2024", today) == 0.5
    assert cv.years_from_dates("2022 - Present", today) == 5.0

    both = cv.years_from_dates(
        "Jan 2023 - Dec 2023\nJun 2023 - Dec 2024",
        today,
    )
    assert both == 2.0


def test_education_dates_are_not_counted_as_experience():
    text = (
        "Education\nBSc in CSE 2018 - 2022\n"
        "Experience\nDeveloper, ABC Jan 2023 - Dec 2023"
    )
    assert cv.find_years(text) == 1.0


def test_years_use_oldest_start_to_newest_end_and_ignore_gaps():
    today = date(2026, 12, 1)
    text = (
        "Experience\nDev, ABC Jan 2018 - Dec 2018\n"
        "Dev, XYZ Jan 2022 - Dec 2022"
    )
    assert cv.find_years(text, today) == 5.0
    assert cv.find_years("Fresh graduate", today) == 0.0
    assert cv.find_years("3 years of experience in Python", today) == 0.0


def test_projects_have_summary_and_tech():
    projects = {
        project["name"]: project
        for project in cv.find_project_details(CV)
    }

    assert set(projects) == {"PrepNest", "Library Manager"}
    assert "AI mock interview platform" in projects["PrepNest"]["summary"]
    assert {"FastAPI", "React"} <= set(projects["PrepNest"]["tech"])
    assert {"Java", "MySQL"} <= set(projects["Library Manager"]["tech"])


def test_find_projects_still_returns_names_and_falls_back_to_roles():
    assert cv.find_projects(CV) == ["PrepNest", "Library Manager"]
    assert cv.find_projects(
        "Organizing Secretary\nGeneral Member"
    ) == ["Organizing Secretary", "General Member"]


def test_education_and_role():
    assert cv.find_education(CV).startswith("BSc in Computer Science")
    assert cv.detect_role(
        ["Python", "SQL", "Pandas", "Excel"]
    ) == Role.data_analyst
    assert cv.detect_role(
        ["Python", "PyTorch", "Machine learning"]
    ) == Role.ai_ml
    assert cv.detect_role(
        ["React", "Node.js", "Git"]
    ) == Role.developer
    assert cv.detect_role([]) is None


def test_experience_parser_returns_role_and_organization():
    experience = cv.find_experience(CV)

    assert experience
    assert any(
        entry.role == "Software Engineer Intern"
        and entry.org == "ABC Ltd"
        for entry in experience
    )


def test_education_gap_parser_returns_a_non_negative_value():
    gap = cv.find_education_gap(CV)

    assert gap is None or gap >= 0


def test_cv_endpoint_returns_the_full_profile():
    doc = Document()
    for line in CV.splitlines():
        doc.add_paragraph(line)

    buf = io.BytesIO()
    doc.save(buf)

    response = TestClient(app).post(
        "/profile/cv",
        files={"file": ("cv.docx", buf.getvalue())},
    )

    assert response.status_code == 200, response.text

    profile = CvProfile(**response.json())
    skills = {skill.name: skill.confidence for skill in profile.skills}

    assert skills["React"] > skills["Python"] > 0.5
    assert "PostgreSQL" in skills
    assert "JavaScript" in skills
    assert profile.years_of_experience > 1
    assert [project.name for project in profile.projects] == [
        "PrepNest",
        "Library Manager",
    ]
    assert profile.education.startswith("BSc")
    assert profile.detected_role == Role.developer
    assert profile.experience
    assert profile.gap_years is None or profile.gap_years >= 0

def test_a_sentence_ending_in_skills_is_not_a_heading():
    assert cv.find_heading("Helps students practice typing skills") is None
    assert cv.find_heading("Built an app to improve typing skills") is None
    for heading in ("Skills", "TECHNICAL SKILLS", "Key Skills:", "Skills & Proficiencies", "Areas of Expertise"):
        assert cv.find_heading(heading) == "skills", heading


def test_projects_section_is_not_cut_by_a_line_about_skills():
    text = "Projects\nTyping Tutor - web app\n• Helps students practice typing skills\nWeather App | React\nShows forecasts for any city.\n"
    names = [p["name"] for p in cv.find_project_details(text)]
    assert names == ["Typing Tutor", "Weather App"]
    assert cv.extract_skill_entries(text) == []
