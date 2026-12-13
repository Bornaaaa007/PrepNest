"""
Fixed demo data for Day 1. Nothing here is computed: it exists so the frontend can run a full
interview loop against the real endpoints before any AI piece is built.

Each endpoint's real implementation replaces its stub on Day 2 to 3 behind the same response shape.
Delete a stub from this file once its endpoint is live.
"""
from datetime import datetime, timedelta, timezone

from .schemas import (
    AnswerResponse,
    AnswerScore,
    CvProfile,
    GithubProfile,
    GithubRepo,
    Language,
    Level,
    Pause,
    PostureSummary,
    Project,
    Question,
    QuestionPlan,
    Report,
    ReportAnswer,
    ReportDelivery,
    Role,
    Skill,
    SpeechMetrics,
)

STUB_QUESTIONS: list[Question] = [
    Question(
        id="q1",
        text="Tell me about yourself and the kind of software you enjoy building.",
        type="HR",
        difficulty=1,
        source="bank",
        reason="A warm-up question: it lets you settle in and shows how clearly you introduce yourself.",
    ),
    Question(
        id="q2",
        text="What is the difference between a list and a tuple in Python, and when would you pick each?",
        type="technical",
        skill="Python",
        difficulty=2,
        source="bank",
        reason="Python is your strongest skill on your CV and GitHub, so we start with a core concept.",
    ),
    Question(
        id="q3",
        text="Explain how a REST API differs from a function call inside the same program.",
        type="technical",
        skill="REST APIs",
        difficulty=3,
        source="bank",
        reason="You list REST APIs on your CV. This checks you understand the idea, not only the tools.",
    ),
    Question(
        id="q4",
        text="In your project 'PrepNest', how did you decide where the browser ends and the server begins?",
        type="technical",
        skill="System design",
        difficulty=3,
        source="github",
        reason="Generated from your GitHub project to check you can explain your own design choices.",
    ),
    Question(
        id="q5",
        text="Describe a time a deadline was at risk. What did you do and what was the result?",
        type="situational",
        difficulty=2,
        source="bank",
        reason="Most interviews include one teamwork or pressure question. Answer it with the STAR steps.",
    ),
]

# Open sessions, in memory only (lost on restart). Day 2 replaces this with the database.
# session_id -> {"questions", "index", "answered", "results": {index: AnswerResponse}, "created_at", "user_id", "role", "level", "language", "minutes"}
SESSIONS: dict[str, dict] = {}

_NOW = datetime(2026, 12, 12, 10, 0, tzinfo=timezone.utc)


def question_at(index: int) -> Question | None:
    return STUB_QUESTIONS[index] if 0 <= index < len(STUB_QUESTIONS) else None


def stub_cv_profile() -> CvProfile:
    return CvProfile(
        skills=[
            Skill(name="Python", confidence=0.9, sources=["cv"]),
            Skill(name="JavaScript", confidence=0.8, sources=["cv"]),
            Skill(name="React", confidence=0.7, sources=["cv"]),
            Skill(name="SQL", confidence=0.6, sources=["cv"]),
            Skill(name="REST APIs", confidence=0.6, sources=["cv"]),
        ],
        years_of_experience=1.5,
        projects=[
            Project(
                name="PrepNest",
                summary="AI mock interview platform for Bangladeshi tech graduates.",
                tech=["React", "FastAPI", "Supabase"],
            ),
            Project(name="Library Manager", summary="Desktop app for a university library.", tech=["Java", "MySQL"]),
        ],
        education="BSc in Computer Science and Engineering",
        detected_role=Role.developer,
    )


def stub_github_profile(username: str) -> GithubProfile:
    return GithubProfile(
        username=username,
        languages={"JavaScript": 0.55, "Python": 0.35, "CSS": 0.10},
        repos=[
            GithubRepo(
                name="PrepNest",
                url=f"https://github.com/{username}/PrepNest",
                language="JavaScript",
                stars=3,
                description="AI mock interviews for tech graduates.",
            ),
            GithubRepo(
                name="library-manager",
                url=f"https://github.com/{username}/library-manager",
                language="Java",
                stars=0,
                description="Library desktop app.",
            ),
        ],
        skills=[
            Skill(name="JavaScript", confidence=0.85, sources=["github"]),
            Skill(name="Python", confidence=0.7, sources=["github"]),
            Skill(name="React", confidence=0.7, sources=["github"]),
        ],
    )


def stub_question_plan(role: Role, level: Level, num_questions: int) -> QuestionPlan:
    qs = (STUB_QUESTIONS * 2)[:num_questions]  # repeats ids past 5; fine for a stub
    return QuestionPlan(role=role, level=level, questions=qs)


def stub_speech_metrics() -> SpeechMetrics:
    return SpeechMetrics(
        duration_sec=32.4,
        word_count=78,
        wpm=144.4,
        filler_count=3,
        fillers={"um": 2, "like": 1},
        pause_count=1,
        longest_pause_sec=2.6,
        pauses=[Pause(start=14.2, end=16.8)],
        grammar_errors_per_100_words=2.6,
        grammar_score=84,
        grammar_tip="Watch subject and verb agreement: say 'the data shows' or 'the data show' consistently.",
    )


def stub_posture(given: PostureSummary | None) -> PostureSummary:
    return given or PostureSummary(upright_pct=78, eye_contact_pct=64, fidget_count=3, seconds=32)


def stub_score() -> AnswerScore:
    return AnswerScore(
        content_correctness=4,
        relevance=4,
        completeness=3,
        structure=3,
        overall=3.5,
        feedback="Clear and on topic. Add one concrete example to show depth.",
        better_answer="A list is mutable, so use it for items that change. A tuple is immutable, so use it for fixed data such as coordinates; it is also hashable and can be a dictionary key.",
    )


def stub_skipped_metrics() -> SpeechMetrics:
    return SpeechMetrics(duration_sec=0, word_count=0, wpm=None, filler_count=0, pause_count=0, longest_pause_sec=0)


def stub_skipped_score() -> AnswerScore:
    return AnswerScore(
        content_correctness=0, relevance=0, completeness=0, structure=None, overall=0,
        feedback="No answer was recorded for this question.", better_answer=None,
    )


def stub_answer(
    session_id: str,
    index: int,
    language: Language,
    posture: PostureSummary | None,
    questions: list[Question] | None = None,
    skipped: bool = False,
    speech: dict | None = None,
) -> AnswerResponse:
    """`questions` is the session's own list; without it the fixed 5 stub questions are used.

    `speech` = {"transcript", "metrics"} from app/services/speech.py. When given, the transcript and speech metrics are
    real (Whisper); the score and delivery feedback are still fixed demo values until the answer scorer exists.
    """
    silent = bool(speech) and not skipped and speech["metrics"].word_count == 0
    qs = questions or STUB_QUESTIONS
    q = qs[index] if 0 <= index < len(qs) else qs[-1]
    nxt = qs[index + 1] if 0 <= index + 1 < len(qs) else None
    return AnswerResponse(
        session_id=session_id,
        question_id=q.id,
        transcript=(
            ""
            if skipped
            else speech["transcript"]
            if speech
            else "This is a stub transcript. I would use a list when the items change and a tuple "
            "when the data is fixed, for example a pair of coordinates."
        ),
        language=language,
        speech_metrics=stub_skipped_metrics() if skipped else speech["metrics"] if speech else stub_speech_metrics(),
        posture=stub_posture(posture),
        score=stub_skipped_score() if skipped or silent else stub_score(),
        delivery_score=None if skipped or silent else 82,
        delivery_feedback=None if skipped or silent else "Good pace. Cut the filler words 'um' and 'like' and you will sound more confident.",
        done=nxt is None,
        next_question=nxt,
        next_audio_url=None,
    )


def session_report(report_id: str, sess: dict) -> Report:
    """Report built from what really happened in a session: its question list and each answer's stored result.

    Transcripts and speech numbers are whatever /answer returned (real when speech-to-text is on). The per-answer scores
    are still the fixed demo values until the answer scorer exists, so `stub` stays true. A skipped or unanswered
    question counts as 0 in the overall score.
    """
    answers = []
    for i, q in enumerate(sess["questions"]):
        res = sess["results"].get(i)
        if res is None:
            answers.append(ReportAnswer(question=q, transcript="", score=stub_skipped_score(), speech_metrics=stub_skipped_metrics()))
        else:
            answers.append(ReportAnswer(
                question=q, transcript=res.transcript, score=res.score, speech_metrics=res.speech_metrics,
                posture=res.posture, delivery_score=res.delivery_score,
            ))
    spoken = [a for a in answers if a.transcript.strip()]
    metrics = [a.speech_metrics for a in spoken]
    wpms = [m.wpm for m in metrics if m.wpm]
    wpm = round(sum(wpms) / len(wpms), 1) if wpms else None
    scores = [a.delivery_score for a in spoken if a.delivery_score is not None]
    uprights = [a.posture.upright_pct for a in spoken if a.posture and a.posture.upright_pct is not None]
    fillers = sum(m.filler_count for m in metrics)
    overall = round(sum(a.score.overall for a in answers) / len(answers) * 20) if answers else 0
    return Report(
        report_id=report_id,
        session_id=report_id,
        user_id=sess["user_id"],
        role=sess["role"],
        level=sess["level"],
        language=sess["language"],
        created_at=sess["created_at"],
        finished_at=datetime.now(timezone.utc).isoformat(),
        overall=overall,
        answers=answers,
        delivery=ReportDelivery(
            words=sum(m.word_count for m in metrics),
            wpm=wpm,
            pace=None if wpm is None else "slow" if wpm < 110 else "fast" if wpm > 170 else "good",
            fillers=fillers,
            pauses=sum(m.pause_count for m in metrics),
            longest_pause_sec=max((m.longest_pause_sec for m in metrics), default=0.0),
            posture=round(sum(uprights) / len(uprights)) if uprights else None,
            delivery_score=round(sum(scores) / len(scores)) if scores else 0,
        ),
        tips=[
            "Use the STAR steps (situation, task, action, result) for every behavioral answer.",
            f"You used {fillers} filler words. Pause silently instead." if fillers else "No filler words detected: keep that steady pace.",
            "Add one concrete example from your own project to each technical answer.",
        ],
        progress=[],
        stub=True,
    )


def stub_report(report_id: str) -> Report:
    """Report for a session id. A real session (in SESSIONS) is built from its own answers; any other id gets the fixed demo."""
    sess = SESSIONS.get(report_id)
    if sess:
        return session_report(report_id, sess)
    questions = sess["questions"] if sess else STUB_QUESTIONS
    answers = [
        ReportAnswer(
            question=q,
            transcript="This is a stub transcript for the report.",
            score=stub_score(),
            speech_metrics=stub_speech_metrics(),
            posture=stub_posture(None),
            delivery_score=82,
        )
        for q in questions
    ]
    return Report(
        report_id=report_id,
        session_id=report_id,
        user_id=sess["user_id"] if sess else "demo-user",
        role=sess["role"] if sess else Role.developer,
        level=sess["level"] if sess else Level.junior,
        language=sess["language"] if sess else Language.en,
        created_at=(_NOW - timedelta(minutes=9)).isoformat(),
        finished_at=_NOW.isoformat(),
        overall=76,
        answers=answers,
        delivery=ReportDelivery(
            words=390,
            wpm=144.4,
            pace="good",
            fillers=15,
            pauses=5,
            longest_pause_sec=2.6,
            grammar=84,
            fluency=80,
            posture=78,
            delivery_score=82,
        ),
        tips=[
            "Use the STAR steps (situation, task, action, result) for every behavioral answer.",
            "Cut filler words: you said 'um' and 'like' 15 times. Pause silently instead.",
            "Add one concrete example from your own project to each technical answer.",
        ],
        progress=[58, 64, 70, 76],
        stub=True,
    )
