"""Picks interview questions from the question bank CSV (owner: Member 2).

Ranking v1: keep the questions for the candidate's role and level, then score each one by how well it matches the
candidate's skills using TF-IDF and cosine similarity (written by hand, so no extra package is needed).

Ranking v2 (Day 4):
  * all 5 roles: the number of HR / situational slots depends on the role (Product Manager has few technical
    questions in the bank, so it gets more situational ones), and a role + level group that is too small borrows
    from the neighbouring level of the same role;
  * difficulty progression: the chosen questions are ordered from easy to hard, and `next_target` / `pick_next`
    choose the next question during the interview (harder after a good answer, easier after a weak one);
  * every question carries a "why this question" line (`reason`): the skill match, then a short note on where it
    sits in the progression.
"""
import csv
import math
import random
import re
from collections import Counter
from functools import lru_cache
from pathlib import Path

from ..schemas import Level, Question, QuestionPlan, Role

CSV_PATH = Path(__file__).resolve().parents[1] / "data" / "interview_bank_questions.csv"


@lru_cache(maxsize=1)
def load_bank() -> list[dict]:
    """Read the CSV once and keep it in memory."""
    with CSV_PATH.open(encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def row_skills(row: dict) -> list[str]:
    return [s.strip() for s in row["skills"].split(";") if s.strip()]


# ---------- TF-IDF

STOP = {
    "the", "a", "an", "of", "and", "or", "to", "in", "on", "for", "is", "are", "do", "does", "how", "what", "why",
    "you", "your", "with", "can", "it", "that", "this", "when", "would", "about", "between", "use", "used", "using",
    "from", "as", "at", "by", "be", "have", "has", "which", "if", "them", "their",
}
TOKEN = re.compile(r"[a-z][a-z0-9+#]*")  # keeps c++ and c# whole

# The bank is tagged by concept ("Databases", "REST APIs", "Frontend"), not by tool. So a tool on the candidate's
# profile also searches for the concepts it belongs to. These extra words count half as much as the skill itself.
RELATED = {
    "postgresql": "sql databases", "mysql": "sql databases", "mongodb": "databases nosql", "supabase": "sql databases",
    "firebase": "databases", "redis": "caching databases", "sql": "databases",
    "react": "frontend javascript web", "react native": "frontend javascript mobile", "next.js": "frontend javascript react",
    "angular": "frontend javascript", "vue": "frontend javascript", "html": "frontend web", "css": "frontend web",
    "node.js": "javascript backend rest apis", "express": "javascript backend rest apis",
    "django": "python backend rest apis", "flask": "python backend rest apis", "fastapi": "python backend rest apis",
    "spring boot": "java backend rest apis", "laravel": "php backend rest apis", "rest api": "rest apis http",
    "flutter": "mobile", "android": "mobile java kotlin",
    "docker": "devops deployment", "kubernetes": "devops deployment docker", "aws": "cloud devops", "azure": "cloud devops",
    "git": "version control", "linux": "operating systems", "networking": "network",
    "machine learning": "model training", "deep learning": "neural networks machine learning",
    "tensorflow": "deep learning machine learning", "pytorch": "deep learning machine learning",
    "pandas": "python data", "numpy": "python data", "statistics": "probability",
    "tableau": "dashboards data visualisation", "power bi": "dashboards data visualisation", "excel": "data",
    "oop": "design patterns", "web development": "frontend web backend",
}
MIN_MATCH = 0.08  # a skill "matches" a question when their similarity is at least this

# Soft-skill questions (self-pitch, likeability, communication style) were added after recruiter feedback. They should
# come up now and then, not in every interview: at most one per interview, in about this share of interviews.
SOFT_SKILL_PREFIX = "rec26_soft_"
SOFT_SKILL_CHANCE = 0.3

LEVEL_ORDER = ["junior", "mid", "senior"]
CATEGORY_ORDER = {"HR": 0, "technical": 1, "situational": 2}  # tie-break when two questions are equally hard

# (HR slots, situational slots) for an interview of 5 or more questions. Fewer questions use fewer slots.
# The rest is technical. Product Manager has only 2 to 12 technical questions per level, so it asks more situational ones.
ROLE_MIX = {"Developer": (1, 1), "IT": (1, 1), "AI/ML": (1, 1), "Data Analyst": (1, 1), "Product Manager": (1, 2)}

# Adaptive difficulty: what the last answer's overall score (0 to 5) does to the next question's difficulty (1 to 5).
GOOD_ANSWER = 3.5
WEAK_ANSWER = 2.0

STAGE_EASY = "Asked early: it is one of the easier questions in this interview."
STAGE_HARD = "Asked later: it is one of the harder questions in this interview."
ADAPT_UP = "Your last answer was strong, so this question is harder."
ADAPT_DOWN = "Your last answer was weaker, so this question is a little easier."
ADAPT_SAME = "Your last answer was fair, so this question stays at the same level."
STAGES = (STAGE_EASY, STAGE_HARD, ADAPT_UP, ADAPT_DOWN, ADAPT_SAME)


def stem(word: str) -> str:
    return word[:-1] if len(word) > 3 and word.endswith("s") and not word.endswith("ss") else word


def tokens(text: str) -> list[str]:
    """Lower-case words (plural removed, filler words dropped) plus every pair of neighbouring words."""
    words = [stem(w) for w in TOKEN.findall(text.lower()) if w not in STOP]
    return words + [f"{a} {b}" for a, b in zip(words, words[1:])]


@lru_cache(maxsize=1)
def index() -> tuple[dict[str, float], dict[str, dict[str, float]]]:
    """(idf, vectors). One unit-length TF-IDF vector per bank question, built once from skills, text and rubric."""
    rows = load_bank()
    docs = [Counter(tokens(f"{row['skills']} ; " * 3 + f"{row['text']} {row['rubric']}")) for row in rows]  # tags count 3x
    df = Counter(t for doc in docs for t in doc)
    idf = {t: math.log((1 + len(docs)) / (1 + n)) + 1 for t, n in df.items()}
    vectors = {}
    for row, doc in zip(rows, docs):
        vec = {t: (1 + math.log(n)) * idf[t] for t, n in doc.items()}
        norm = math.sqrt(sum(x * x for x in vec.values())) or 1
        vectors[row["bank_question_id"]] = {t: x / norm for t, x in vec.items()}
    return idf, vectors


def query_vector(skills: list[str], related: bool = True) -> dict[str, float]:
    """Unit-length TF-IDF vector for a list of skill names. Words the bank never uses are ignored."""
    idf, _ = index()
    weight: Counter = Counter()
    for skill in skills:
        for t in tokens(skill):
            weight[t] += 1.0
        if related:
            for t in tokens(RELATED.get(skill.strip().lower(), "")):
                weight[t] += 0.5
    vec = {t: w * idf[t] for t, w in weight.items() if t in idf}
    norm = math.sqrt(sum(x * x for x in vec.values())) or 1
    return {t: x / norm for t, x in vec.items()}


def cosine(query: dict[str, float], row: dict) -> float:
    vec = index()[1][row["bank_question_id"]]
    return sum(w * vec.get(t, 0.0) for t, w in query.items())


def matches(row: dict, skills: list[str]) -> list[tuple[str, bool]]:
    """Candidate skills that match this question, each with True if the skill itself appears (not only a related one)."""
    found = []
    for skill in skills:
        if cosine(query_vector([skill]), row) >= MIN_MATCH:
            found.append((skill.strip(), cosine(query_vector([skill], related=False), row) >= MIN_MATCH))
    return found


def score(row: dict, query: dict[str, float]) -> float:
    """Higher is better. Skill similarity matters most; where the question was asked and how well sourced is a tie-breaker."""
    points = 20.0 * cosine(query, row)
    points += 0.3 * min(int(row["bd_company_count"] or 0), 3)  # asked by Bangladeshi companies
    if row["origin"] == "source_paraphrased":
        points += 0.4
    elif row["origin"] == "source_topic_expanded":
        points += 0.2
    return points


def reason_for(row: dict, skills: list[str]) -> str:
    found = matches(row, skills)
    if found:
        names = ", ".join(s for s, _ in found)
        if any(direct for _, direct in found):
            return f"Chosen because your profile lists {names}."
        return f"Chosen because your profile lists {names}, and this question covers {row_skills(row)[0]}."
    level, role = row["level"], row["role"]
    if int(row["bd_company_count"] or 0) > 0:
        return f"Reported in Bangladeshi company interviews, and suited to a {level} {role} role."
    if row["category"] == "HR":
        return f"A common HR question for a {level} {role} candidate."
    if row["category"] == "situational":
        return f"Checks how you handle a real {role} work situation."
    return f"Tests {row_skills(row)[0]}, relevant to a {level} {role} role."


def with_stage(reason: str, stage: str) -> str:
    """The reason with one progression sentence at the end (any earlier one is replaced)."""
    for old in STAGES:
        reason = reason.replace(" " + old, "")
    return f"{reason} {stage}" if stage else reason


def bank_row(question_id: str) -> dict | None:
    """The bank row for a question id: "68" (ranking endpoint) or "bank_68" (frontend). None for any other id."""
    raw = str(question_id).removeprefix("bank_")
    return _by_id().get(raw)


@lru_cache(maxsize=1)
def _by_id() -> dict[str, dict]:
    return {r["bank_question_id"]: r for r in load_bank()}


def next_target(previous_difficulty: int, overall: float) -> tuple[int, str]:
    """Difficulty (1 to 5) wanted for the next question, and the sentence that explains it to the candidate."""
    if overall >= GOOD_ANSWER:
        return min(5, previous_difficulty + 1), ADAPT_UP
    if overall < WEAK_ANSWER:
        return max(1, previous_difficulty - 1), ADAPT_DOWN
    return previous_difficulty, ADAPT_SAME


def pick_next(remaining: list[tuple[int, int]], target: int) -> int:
    """remaining = [(position, difficulty), ...] in the planned order. Returns the position whose difficulty is
    closest to the target; on a tie the earlier position (the better skill match) wins."""
    return min(remaining, key=lambda pd: (abs(pd[1] - target), pd[0]))[0]


def neighbour_levels(level: str) -> list[str]:
    """The other levels, nearest first (mid -> junior, senior; senior -> mid, junior)."""
    i = LEVEL_ORDER.index(level)
    return sorted((l for l in LEVEL_ORDER if l != level), key=lambda l: abs(LEVEL_ORDER.index(l) - i))


def is_soft_skill(row: dict) -> bool:
    return (row.get("question_key") or "").startswith(SOFT_SKILL_PREFIX)


def pick(rows: list[dict], count: int, used_skills: set[str]) -> list[dict]:
    """Take the best rows, avoiding a repeated main skill while other choices remain."""
    chosen, repeats = [], []
    for row in rows:
        if len(chosen) == count:
            break
        main = row_skills(row)[0].lower()
        if main in used_skills:
            repeats.append(row)
        else:
            chosen.append(row)
            used_skills.add(main)
    return chosen + repeats[: count - len(chosen)]


def plan_questions(
    role: Role, level: Level, skills: list[str], num_questions: int, exclude_ids: list[str] | None = None
) -> QuestionPlan:
    pool = [r for r in load_bank() if r["role"] == role.value and r["level"] == level.value]
    for other in neighbour_levels(level.value):  # a small role + level group borrows from the nearest level
        if len(pool) >= num_questions:
            break
        pool += [r for r in load_bank() if r["role"] == role.value and r["level"] == other]
    random.shuffle(pool)

    # Leave out recently asked questions. If too few are left, reuse the ones asked longest ago.
    age = {qid: i for i, qid in enumerate(exclude_ids or [])}  # oldest first
    fresh = [r for r in pool if r["bank_question_id"] not in age]
    if len(fresh) < num_questions:
        seen = sorted((r for r in pool if r["bank_question_id"] in age), key=lambda r: age[r["bank_question_id"]])
        fresh += seen[: num_questions - len(fresh)]
    pool = fresh

    # Best match first. A little random jitter keeps near-equal questions from always coming out in the same order.
    query = query_vector(skills)
    pool.sort(key=lambda r: -(score(r, query) + random.random() * 0.5))

    # Soft-skill questions only occasionally: the best-ranked one is asked in about SOFT_SKILL_CHANCE of interviews.
    soft = [r for r in pool if is_soft_skill(r)]
    pool = [r for r in pool if not is_soft_skill(r)]
    if soft and random.random() < SOFT_SKILL_CHANCE:
        pool.insert(0, soft.pop(0))

    by_type = {t: [r for r in pool if r["category"] == t] for t in ("HR", "technical", "situational")}
    used: set[str] = set()

    # HR and situational questions when there is room (how many depends on the role), the rest technical.
    hr_slots, situational_slots = ROLE_MIX.get(role.value, (1, 1))
    hr = pick(by_type["HR"], hr_slots if num_questions >= 3 else 0, used)
    if num_questions < 5:
        situational_slots = 1 if num_questions >= 2 else 0
    situational = pick(by_type["situational"], situational_slots, used)
    technical = pick(by_type["technical"], num_questions - len(hr) - len(situational), used)

    # Some role/level groups have few technical or no HR questions, so fill any gap.
    chosen = hr + technical + situational
    chosen += [r for r in pool + soft if r not in chosen][: num_questions - len(chosen)]

    # Difficulty progression: easy first, harder later (equal difficulty keeps the skill-match order, HR before
    # technical before situational).
    chosen.sort(key=lambda r: (int(r["difficulty"]), CATEGORY_ORDER[r["category"]]))
    easiest, hardest = (int(chosen[0]["difficulty"]), int(chosen[-1]["difficulty"])) if chosen else (0, 0)

    def stage(row: dict) -> str:
        if easiest == hardest:
            return ""
        return STAGE_EASY if int(row["difficulty"]) == easiest else STAGE_HARD if int(row["difficulty"]) == hardest else ""

    questions = [
        Question(
            id=row["bank_question_id"],
            text=row["text"],
            type=row["category"],
            skill=row_skills(row)[0],
            difficulty=int(row["difficulty"]),
            source="bank",
            reason=with_stage(reason_for(row, skills), stage(row)),
            model_answer=row["model_answer"],
        )
        for row in chosen
    ]
    return QuestionPlan(role=role, level=level, questions=questions)