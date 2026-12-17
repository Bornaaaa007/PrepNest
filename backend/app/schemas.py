
"""
The PrepNest API contract, as Pydantic models.

These models ARE the contract. FastAPI turns them into /docs and /openapi.json,
so all four members code against the same shapes.

Conventions
- Role, level and language use fixed values.
- Rubric scores per answer are 0 to 5.
- Report and delivery scores are 0 to 100.
- Times are in seconds, percentages are 0 to 100.
"""
from enum import Enum
from typing import Optional

from pydantic import BaseModel, Field


# ---------- shared enums

class Role(str, Enum):
    developer = "Developer"
    it = "IT"
    data_analyst = "Data Analyst"
    ai_ml = "AI/ML"
    product_manager = "Product Manager"


class Level(str, Enum):
    junior = "junior"
    mid = "mid"
    senior = "senior"


class Language(str, Enum):
    en = "en"
    bn = "bn"


class QuestionType(str, Enum):
    technical = "technical"
    hr = "HR"
    situational = "situational"


class QuestionSource(str, Enum):
    bank = "bank"
    cv = "cv"
    github = "github"
    ai = "ai"
    local = "local"


class Mode(str, Enum):
    video = "video"
    audio = "audio"


# ---------- profile: POST /profile/cv and POST /profile/github

class Skill(BaseModel):
    name: str
    confidence: float = Field(
        ge=0,
        le=1,
        description="0 to 1. Rises when CV and GitHub agree.",
    )
    sources: list[str] = Field(
        default_factory=list,
        description='Any of "cv", "github".',
    )


class Project(BaseModel):
    name: str
    summary: str = ""
    tech: list[str] = Field(default_factory=list)


class ExperienceEntry(BaseModel):
    role: str
    org: str


class CvProfile(BaseModel):
    skills: list[Skill]
    years_of_experience: float
    projects: list[Project]
    experience: list[ExperienceEntry] = Field(default_factory=list)
    education: Optional[str] = None
    gap_years: float = Field(
        default=0.0,
        ge=0,
        description="Largest gap between consecutive education periods, in years.",
    )
    detected_role: Optional[Role] = None


class GithubRequest(BaseModel):
    username: str = Field(min_length=1, max_length=39)


class GithubRepo(BaseModel):
    name: str
    url: str
    language: Optional[str] = None
    stars: int = 0
    description: str = ""


class GithubProfile(BaseModel):
    username: str
    languages: dict[str, float] = Field(
        description="Language name -> share of code, 0 to 1."
    )
    repos: list[GithubRepo]
    skills: list[Skill]


class MergeRequest(BaseModel):
    """POST /profile/merge. Send the CV profile, GitHub profile, or both."""
    cv: Optional[CvProfile] = None
    github: Optional[GithubProfile] = None


class MergedProfile(BaseModel):
    skills: list[Skill] = Field(
        description='One entry per skill. "sources" lists where it was found.'
    )
    years_of_experience: float
    projects: list[Project]
    experience: list[ExperienceEntry] = Field(default_factory=list)
    education: Optional[str] = None
    # None means unknown (no CV, e.g. GitHub-only), which is different from a known gap of 0 years.
    gap_years: Optional[float] = Field(default=None, ge=0)
    detected_role: Optional[Role] = None


# ---------- questions: POST /questions/plan

class QuestionPlanRequest(BaseModel):
    role: Role
    level: Level
    skills: list[str] = Field(default_factory=list)
    num_questions: int = Field(
        5,
        ge=1,
        le=10,
    )
    exclude_ids: list[str] = Field(
        default_factory=list,
        max_length=500,
    )


class KeywordRow(BaseModel):
    """Scoring keywords supplied with a question that is not in the built-in keyword file (organization question sets).
    Same syntax and meaning as the columns of interview_answer_keywords.csv: groups split by |, spellings inside a group by ~."""
    core_keywords: str = Field(max_length=4000, description="Must-mention points, e.g. 'index~indexes | b tree~btree'.")
    support_keywords: str = Field("", max_length=4000, description="Nice-to-have points. Same syntax.")
    negative_keywords: str = Field("", max_length=4000, description="Wrong claims that lose points, split by |.")
    required_core: int = Field(2, ge=1, le=10, description="How many core points a full answer needs.")
    support_cap: int = Field(3, ge=0, le=10)
    neg_penalty_each: int = Field(15, ge=0, le=100)
    neg_penalty_cap: int = Field(40, ge=0, le=100)


class Question(BaseModel):
    id: str
    text: str
    type: QuestionType
    skill: Optional[str] = None
    difficulty: int = Field(ge=1, le=5)
    source: QuestionSource
    reason: str = Field(
        description='The "explain why this question" line shown to the candidate.'
    )
    model_answer: Optional[str] = None
    keywords: Optional[KeywordRow] = Field(
        None,
        description="Optional scoring keywords (organization question sets). Used when the question is not in the built-in keyword file.",
    )


class QuestionPlan(BaseModel):
    role: Role
    level: Level
    questions: list[Question]


# ---------- session: POST /session/start and POST /session/{id}/answer

class SessionStartRequest(BaseModel):
    user_id: str
    role: Role
    level: Level
    language: Language = Language.en
    skills: list[str] = Field(
        default_factory=list,
        description="Optional. Skill names from the merged profile.",
    )
    mode: Mode = Mode.video
    subtitles: bool = True
    use_github_questions: bool = False
    minutes: Optional[int] = Field(
        None,
        ge=1,
        le=60,
        description="Chosen interview length (10, 15 or 20). Logged and stored.",
    )
    course: Optional[str] = Field(
        None,
        description="Course viva: the course id from GET /viva/courses. Set = this session is a viva (no follow-ups, weak-topic report).",
    )
    questions: Optional[list[Question]] = Field(
        None,
        min_length=1,
        max_length=20,
        description=(
            "The ordered question list built by the frontend "
            "(intro, bank, GitHub, CV, outro). "
            "The server stores it and serves one question per answer. "
            "null = use the fixed stub questions."
        ),
    )


class SessionStartResponse(BaseModel):
    session_id: str
    total_questions: int
    question: Question
    audio_url: Optional[str] = Field(
        None,
        description="Interviewer voice for this question. null means use browser speechSynthesis.",
    )


class Pause(BaseModel):
    start: float
    end: float


class SpeechMetrics(BaseModel):
    duration_sec: float
    word_count: int
    wpm: Optional[float] = None
    filler_count: int
    fillers: dict[str, int] = Field(
        default_factory=dict,
        description='e.g. {"um": 2, "like": 1}.',
    )
    pause_count: int = Field(
        description="Pauses longer than 2 seconds."
    )
    longest_pause_sec: float
    pauses: list[Pause] = Field(default_factory=list)
    grammar_errors_per_100_words: Optional[float] = None
    grammar_score: Optional[int] = Field(None, ge=0, le=100)
    grammar_tip: Optional[str] = None


class PostureSummary(BaseModel):
    """Sent by the frontend with each answer; also stored on the answer row."""
    upright_pct: Optional[float] = Field(None, ge=0, le=100)
    eye_contact_pct: Optional[float] = Field(None, ge=0, le=100)
    fidget_count: Optional[int] = Field(None, ge=0)
    seconds: Optional[float] = Field(None, ge=0)


class AnswerScore(BaseModel):
    """Rubric from FR-6.15. Each criterion is scored from 0 to 5."""
    content_correctness: int = Field(ge=0, le=5)
    relevance: int = Field(ge=0, le=5)
    completeness: int = Field(
        ge=0,
        le=5,
        description="Covers key points and goes beyond the bare definition.",
    )
    structure: Optional[int] = Field(
        None,
        ge=0,
        le=5,
        description="STAR for behavioral questions. null = not applicable.",
    )
    overall: float = Field(
        ge=0,
        le=5,
        description="Average of applicable criteria, one decimal.",
    )
    feedback: str
    better_answer: Optional[str] = Field(
        None,
        description="A model answer shown on the results page.",
    )
    scored: bool = Field(True, description="false = the answer could not be evaluated; it is left out of the overall score.")
    missed_points: list[str] = Field(
        default_factory=list,
        description="Core keyword points the answer did not mention (first spelling of each). Used by the course viva weak-topic report.",
    )


class AnswerResponse(BaseModel):
    session_id: str
    question_id: str
    transcript: str
    language: Language
    speech_metrics: SpeechMetrics
    posture: Optional[PostureSummary] = None
    score: AnswerScore
    delivery_score: Optional[int] = Field(None, ge=0, le=100)
    delivery_feedback: Optional[str] = None
    done: bool = Field(
        description="true when that was the last question: call /finish next."
    )
    next_question: Optional[Question] = None
    next_audio_url: Optional[str] = None


# ---------- course viva: GET /viva/courses, POST /viva/plan, Report.viva

class VivaCourse(BaseModel):
    id: str
    name: str
    topics: list[str]
    question_count: int
    has_code_questions: bool


class VivaPlanRequest(BaseModel):
    course: str
    minutes: Optional[int] = Field(None, ge=1, le=60, description="10, 15 or 20 gives 6, 8 or 10 questions (default 8).")
    exclude_ids: list[str] = Field(default_factory=list, max_length=500, description="Question ids to avoid (from recent vivas).")


class VivaPlan(BaseModel):
    course: str
    course_name: str
    questions: list[Question]


class VivaTopicResult(BaseModel):
    topic: str
    asked: int
    answered: int = Field(description="Asked questions that were not skipped.")
    score: int = Field(ge=0, le=100)
    status: str = Field(description='"weak" (< 40), "revise" (40 to 69) or "strong" (70 and above).')
    missed_points: list[str] = Field(default_factory=list, description="Most frequent first, at most 6.")
    question_ids: list[str] = Field(default_factory=list)


class VivaSummary(BaseModel):
    course: str
    course_name: str
    topics: list[VivaTopicResult] = Field(description="Weakest first.")
    not_covered: list[str] = Field(default_factory=list, description="Course topics with no question this time.")
    strongest: Optional[str] = None
    weakest: Optional[str] = None


# ---------- report

class ReportAnswer(BaseModel):
    question: Question
    transcript: str
    score: AnswerScore
    speech_metrics: SpeechMetrics
    posture: Optional[PostureSummary] = None
    delivery_score: Optional[int] = None
    delivery_feedback: Optional[str] = None


class ReportDelivery(BaseModel):
    """Whole-interview speech and posture numbers."""
    words: int
    wpm: Optional[float] = None
    pace: Optional[str] = Field(None, description='"slow", "good" or "fast".')
    fillers: int
    pauses: int
    longest_pause_sec: float
    grammar: Optional[int] = Field(None, ge=0, le=100)
    fluency: Optional[int] = Field(None, ge=0, le=100)
    posture: Optional[int] = Field(None, ge=0, le=100)
    delivery_score: int = Field(ge=0, le=100)


class Report(BaseModel):
    report_id: str
    session_id: str
    user_id: str
    role: Role
    level: Level
    language: Language
    created_at: str
    finished_at: str
    overall: int = Field(ge=0, le=100)
    answers: list[ReportAnswer]
    delivery: ReportDelivery
    tips: list[str] = Field(
        description="The 3 main tips, shown first on the results page."
    )
    progress: list[int] = Field(
        default_factory=list,
        description="Overall scores of this user's recent sessions, oldest first.",
    )
    stub: bool = Field(
        False,
        description="true while the data is fixed demo JSON.",
    )
    viva: Optional[VivaSummary] = Field(None, description="Course viva sessions only: the weak-topic report.")


# ---------- generic

class Health(BaseModel):
    ok: bool
    service: str
    version: str
    mode: str = Field(
        description='"stub" while endpoints return fixed JSON, "live" once real pieces are wired.'
    )
