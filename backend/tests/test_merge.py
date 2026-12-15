
"""Checks CV/GitHub profile merging, including the additional CV fields."""
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.schemas import (
    CvProfile,
    GithubProfile,
    GithubRepo,
    Level,
    MergedProfile,
    Project,
    Role,
    Skill,
)
from app.services import profile_merge
from app.services.ranking import plan_questions

client = TestClient(app)


def cv_profile():
    return CvProfile(
        skills=[
            Skill(name="Python", confidence=0.7, sources=["cv"]),
            Skill(name="SQL", confidence=0.5, sources=["cv"]),
            Skill(name="React", confidence=0.9, sources=["cv"]),
        ],
        years_of_experience=1.5,
        projects=[
            Project(
                name="PrepNest",
                summary="Mock interviews",
                tech=["React"],
            ),
            Project(
                name="Library Manager",
                summary="",
                tech=["Java"],
            ),
        ],
        education="BSc in Computer Science",
        detected_role=Role.developer,
        experience=[
            {
                "role": "Software Engineer",
                "org": "ABC Ltd",
            }
        ],
        gap_years=2.0,
    )


def github_profile():
    return GithubProfile(
        username="octocat",
        languages={"Python": 0.6, "JavaScript": 0.4},
        repos=[
            GithubRepo(
                name="prepnest",
                url="https://github.com/octocat/prepnest",
                language="JavaScript",
                stars=3,
                description="dup of the CV project",
            ),
            GithubRepo(
                name="library-manager",
                url="https://github.com/octocat/library-manager",
                language="Java",
                stars=0,
                description="",
            ),
            GithubRepo(
                name="api-server",
                url="https://github.com/octocat/api-server",
                language="Python",
                stars=5,
                description="A REST API",
            ),
        ],
        skills=[
            Skill(name="python", confidence=0.6, sources=["github"]),
            Skill(name="JavaScript", confidence=0.7, sources=["github"]),
        ],
    )


def by_name(profile):
    return {skill.name: skill for skill in profile.skills}


def test_cv_only_keeps_the_cv_profile():
    merged = profile_merge.merge(cv_profile(), None)
    skills = by_name(merged)

    assert skills["Python"].confidence == 0.7
    assert skills["Python"].sources == ["cv"]
    assert merged.years_of_experience == 1.5
    assert merged.education == "BSc in Computer Science"
    assert merged.detected_role == Role.developer
    assert [project.name for project in merged.projects] == [
        "PrepNest",
        "Library Manager",
    ]


def test_cv_only_preserves_experience_and_education_gap():
    merged = profile_merge.merge(cv_profile(), None)

    assert len(merged.experience) == 1
    assert merged.experience[0].role == "Software Engineer"
    assert merged.experience[0].org == "ABC Ltd"
    assert merged.gap_years == 2.0


def test_github_only_has_github_skills_and_a_guessed_role():
    merged = profile_merge.merge(None, github_profile())

    assert {skill.name for skill in merged.skills} == {
        "python",
        "JavaScript",
    }
    assert all(
        skill.sources == ["github"]
        for skill in merged.skills
    )
    assert merged.years_of_experience == 0
    assert merged.education is None
    assert merged.experience == []
    assert merged.gap_years is None
    assert merged.detected_role == Role.developer
    assert [project.name for project in merged.projects] == [
        "prepnest",
        "library-manager",
        "api-server",
    ]


def test_a_skill_in_both_sources_is_more_certain():
    merged = profile_merge.merge(cv_profile(), github_profile())
    python = by_name(merged)["Python"]

    assert python.confidence == 0.88
    assert python.sources == ["cv", "github"]
    assert len([
        skill for skill in merged.skills
        if skill.name.lower() == "python"
    ]) == 1


def test_skills_in_one_source_keep_their_confidence_and_source():
    skills = by_name(
        profile_merge.merge(cv_profile(), github_profile())
    )

    assert (
        skills["SQL"].confidence,
        skills["SQL"].sources,
    ) == (0.5, ["cv"])

    assert (
        skills["JavaScript"].confidence,
        skills["JavaScript"].sources,
    ) == (0.7, ["github"])


def test_confidence_is_capped_and_skills_are_sorted_strongest_first():
    strong = [
        Skill(name="Python", confidence=0.9, sources=["cv"])
    ]

    both = profile_merge.merge_skills(
        strong,
        [
            Skill(
                name="Python",
                confidence=0.9,
                sources=["github"],
            )
        ],
    )

    assert both[0].confidence == 0.95

    merged = profile_merge.merge(cv_profile(), github_profile())
    confidences = [skill.confidence for skill in merged.skills]

    assert confidences == sorted(confidences, reverse=True)


def test_projects_are_not_duplicated_across_cv_and_github():
    merged = profile_merge.merge(cv_profile(), github_profile())

    assert [project.name for project in merged.projects] == [
        "PrepNest",
        "Library Manager",
        "api-server",
    ]

    assert merged.projects[2].summary == "A REST API"
    assert merged.projects[2].tech == ["Python"]


def test_merged_skills_work_as_ranking_input():
    merged = profile_merge.merge(cv_profile(), github_profile())

    plan = plan_questions(
        Role.developer,
        Level.junior,
        [skill.name for skill in merged.skills],
        5,
    )

    assert len(plan.questions) == 5


def test_merge_endpoint_preserves_new_cv_fields():
    body = {
        "cv": cv_profile().model_dump(mode="json"),
        "github": github_profile().model_dump(mode="json"),
    }

    response = client.post("/profile/merge", json=body)

    assert response.status_code == 200, response.text

    merged = MergedProfile(**response.json())

    assert by_name(merged)["Python"].confidence == 0.88
    assert merged.experience[0].role == "Software Engineer"
    assert merged.experience[0].org == "ABC Ltd"
    assert merged.gap_years == 2.0


def test_merge_endpoint_accepts_cv_only_and_github_only():
    body = {
        "cv": cv_profile().model_dump(mode="json"),
        "github": github_profile().model_dump(mode="json"),
    }

    assert client.post(
        "/profile/merge",
        json={"cv": body["cv"]},
    ).status_code == 200

    assert client.post(
        "/profile/merge",
        json={"github": body["github"]},
    ).status_code == 200


@pytest.mark.parametrize(
    "body, status",
    [
        ({}, 400),
        ({"cv": None, "github": None}, 400),
        ({"cv": {"skills": "x"}}, 422),
    ],
)
def test_merge_endpoint_rejects_empty_and_invalid(body, status):
    assert client.post(
        "/profile/merge",
        json=body,
    ).status_code == status
