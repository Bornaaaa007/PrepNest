"""Picks interview questions from the question bank CSV (owner: Member 2)."""
import csv
import random
import re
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


def matched_skills(row: dict, skills: list[str]) -> list[str]:
    """Candidate skills found as whole words in the row's skills or question text."""
    haystack = f"{row['skills']} ; {row['text']}".lower()
    found = []
    for skill in skills:
        word = skill.strip().lower()
        if word and re.search(rf"(?<![a-z0-9]){re.escape(word)}(?![a-z0-9+#])", haystack):
            found.append(skill.strip())
    return found


def score(row: dict, skills: list[str]) -> float:
    """Higher is better. A skill match matters most, then how well sourced the question is."""
    points = 10.0 * len(matched_skills(row, skills))
    points += min(int(row["bd_company_count"] or 0), 3)  # asked by Bangladeshi companies
    if row["origin"] == "source_paraphrased":
        points += 2
    elif row["origin"] == "source_topic_expanded":
        points += 1
    return points


def reason_for(row: dict, skills: list[str]) -> str:
    found = matched_skills(row, skills)
    if found:
        return f"Chosen because your profile lists {', '.join(found)}."
    level, role = row["level"], row["role"]
    if int(row["bd_company_count"] or 0) > 0:
        return f"Reported in Bangladeshi company interviews, and suited to a {level} {role} role."
    if row["category"] == "HR":
        return f"A common HR question for a {level} {role} candidate."
    if row["category"] == "situational":
        return f"Checks how you handle a real {role} work situation."
    return f"Tests {row_skills(row)[0]}, relevant to a {level} {role} role."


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
    random.shuffle(pool)

    # Leave out recently asked questions. If too few are left, reuse the ones asked longest ago.
    age = {qid: i for i, qid in enumerate(exclude_ids or [])}  # oldest first
    fresh = [r for r in pool if r["bank_question_id"] not in age]
    if len(fresh) < num_questions:
        seen = sorted((r for r in pool if r["bank_question_id"] in age), key=lambda r: age[r["bank_question_id"]])
        fresh += seen[: num_questions - len(fresh)]
    pool = fresh

    by_type = {t: [r for r in pool if r["category"] == t] for t in ("HR", "technical", "situational")}
    used: set[str] = set()

    # One HR and one situational question when there is room, the rest technical.
    hr = pick(by_type["HR"], 1 if num_questions >= 3 else 0, used)
    situational = pick(by_type["situational"], 1 if num_questions >= 2 else 0, used)
    technical = pick(by_type["technical"], num_questions - len(hr) - len(situational), used)

    # Some role/level groups have few technical or no HR questions, so fill any gap.
    chosen = hr + technical + situational
    chosen += [r for r in pool if r not in chosen][: num_questions - len(chosen)]

    questions = [
        Question(
            id=row["bank_question_id"],
            text=row["text"],
            type=row["category"],
            skill=row_skills(row)[0],
            difficulty=int(row["difficulty"]),
            source="bank",
            reason=reason_for(row, skills),
            model_answer=row["model_answer"],
        )
        for row in chosen
    ]
    return QuestionPlan(role=role, level=level, questions=questions)