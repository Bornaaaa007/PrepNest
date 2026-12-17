"""Course viva: a whole-course oral exam from the university question bank (app/data/course_viva_questions.csv).

  plan(course, n)  one question per topic per pass (so a short viva touches many topics), at most 2 code-reading
                   questions (at least 1 when n >= 6 and the course has any), easy questions first
  enrich(q)        the server, not the client, decides a viva question's topic, difficulty and model answer
  summary(sess)    the weak-topic report: score per topic, weak / revise / strong, and the points that were missed

Questions keep the ids "bank_<id>" (1001 and up, never clashing with the job-interview bank's 1 to 577), so the
existing keyword scorer scores them (scoring._rows merges this file's keywords in).
"""
from __future__ import annotations

import csv
import random
import re
from collections import Counter
from functools import lru_cache
from pathlib import Path
from typing import Iterable, Optional

from ..schemas import Question, QuestionSource, QuestionType, VivaCourse, VivaSummary, VivaTopicResult
from .store import Session

CSV_PATH = Path(__file__).resolve().parents[1] / "data" / "course_viva_questions.csv"

COUNT = {10: 6, 15: 8, 20: 10}
DEFAULT_COUNT = 8
MAX_CODE = 2
WEAK_BELOW, STRONG_FROM = 40, 70

# Courses and their topics are read from the CSV, so adding a course (or a topic) there is all it takes: no list to keep in code.
# Courses keep the CSV's order of first appearance; a course's topics do too. The report's topic labels are the CSV's topic names.
# These ids predate the CSV-driven list and are kept so saved viva history (which stores the id) still matches its course.
_LEGACY_IDS = {
    "Structured Programming (C)": "c", "Object Oriented Programming": "oop", "Data Structures": "ds", "Algorithms": "algo",
    "Database Management Systems": "dbms", "Operating Systems": "os", "Computer Networks": "net", "Software Engineering": "se",
}


def _slug(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-") or "course"


@lru_cache(maxsize=1)
def _catalog() -> dict[str, tuple[str, str, list[str]]]:
    """{course id: (id, CSV course name, topics)} in CSV order."""
    names: dict[str, list[str]] = {}
    for r in load_rows().values():
        topics = names.setdefault(r["course"].strip(), [])
        if r["topic"] not in topics:
            topics.append(r["topic"])
    out: dict[str, tuple[str, str, list[str]]] = {}
    for name, topics in names.items():
        cid = _LEGACY_IDS.get(name) or _slug(name)
        while cid in out:  # two different names slugging alike: keep both reachable
            cid += "-2"
        out[cid] = (cid, name, topics)
    return out


def course_ids() -> list[str]:
    return list(_catalog())


def course_info(course_id: str) -> Optional[tuple[str, str, list[str]]]:
    return _catalog().get(course_id)


def _bank_int(raw: str) -> Optional[int]:
    try:
        return int(str(raw).removeprefix("bank_"))
    except ValueError:
        return None


@lru_cache(maxsize=1)
def load_rows() -> dict[int, dict]:
    """{bank_question_id: csv row}"""
    with open(CSV_PATH, encoding="utf-8-sig", newline="") as f:
        return {int(r["bank_question_id"]): r for r in csv.DictReader(f)}


def _course_rows(course_id: str) -> list[dict]:
    name = _catalog()[course_id][1]
    return [r for r in load_rows().values() if r["course"].strip() == name]


def is_code(row: dict) -> bool:
    return "\n" in row["question_text"]


def list_courses() -> list[VivaCourse]:
    out = []
    for cid, name, topics in _catalog().values():
        rows = _course_rows(cid)
        out.append(VivaCourse(id=cid, name=name, topics=topics, question_count=len(rows), has_code_questions=any(is_code(r) for r in rows)))
    return out


def _question(row: dict, course_name: str) -> Question:
    return Question(
        id=f"bank_{row['bank_question_id']}", text=row["question_text"], type=QuestionType.technical, skill=row["topic"],
        difficulty=int(row["difficulty"]), source=QuestionSource.bank, reason=f"{course_name} viva: {row['topic']}",
        model_answer=row["model_answer"] or None,
    )


def count_for(minutes: Optional[int]) -> int:
    return COUNT.get(minutes or 0, DEFAULT_COUNT)


def plan(course_id: str, n: int, exclude_ids: Iterable[str] = (), rng: Optional[random.Random] = None) -> list[Question]:
    rng = rng or random.Random()
    _, name, _topics = _catalog()[course_id]
    rows = _course_rows(course_id)
    skip = {i for i in (_bank_int(x) for x in exclude_ids) if i is not None}
    pool = [r for r in rows if int(r["bank_question_id"]) not in skip]
    if len(pool) < n:
        pool = rows  # the user has seen most of the course: allow repeats rather than a short viva
    n = min(n, len(pool))
    by_topic: dict[str, list[dict]] = {}
    for r in pool:
        by_topic.setdefault(r["topic"], []).append(r)
    for lst in by_topic.values():
        rng.shuffle(lst)
    chosen: list[dict] = []
    code_left = MAX_CODE
    code_rows = [r for r in pool if is_code(r)]
    if n >= 6 and code_rows:  # at least one code-reading question
        first = rng.choice(code_rows)
        chosen.append(first)
        by_topic[first["topic"]].remove(first)
        code_left -= 1
    taken = Counter(r["topic"] for r in chosen)
    order = list(by_topic)
    rng.shuffle(order)
    while len(chosen) < n:
        # the topic with the fewest questions so far goes next (ties keep the shuffled order): one per topic per pass
        pickable = [t for t in order if any(not is_code(r) or code_left > 0 for r in by_topic[t])]
        if not pickable:
            break
        t = min(pickable, key=lambda x: taken[x])
        r = next(r for r in by_topic[t] if not is_code(r) or code_left > 0)
        by_topic[t].remove(r)
        code_left -= is_code(r)
        taken[t] += 1
        chosen.append(r)
    rng.shuffle(chosen)
    chosen.sort(key=lambda r: int(r["difficulty"]))  # warm-up first; stable, so the shuffle holds within a level
    return [_question(r, name) for r in chosen]


def enrich(q: Question) -> Question:
    """Topic, difficulty and model answer of a viva question come from the CSV, never from the client."""
    i = _bank_int(q.id)
    row = load_rows().get(i) if i is not None else None
    if row is None:
        return q
    return q.model_copy(update={"skill": row["topic"], "difficulty": int(row["difficulty"]), "model_answer": row["model_answer"] or None})


def is_viva(sess: Session) -> bool:
    return bool((sess.skill_profile or {}).get("course"))


def status_for(score: int) -> str:
    return "weak" if score < WEAK_BELOW else ("strong" if score >= STRONG_FROM else "revise")


def summary(sess: Session) -> VivaSummary:
    course_id = sess.skill_profile.get("course")
    info = course_info(course_id)
    name, all_topics = (info[1], info[2]) if info else (str(course_id), [])
    asked = sess.questions[: len(sess.answers)]  # questions never reached are not "weak"
    buckets: dict[str, list] = {}
    for q, a in zip(asked, sess.answers):
        topic = q.skill or "Other"
        buckets.setdefault(topic, []).append((q, a))
    results: list[VivaTopicResult] = []
    for topic, items in buckets.items():
        points = [(a.score.overall * 20 if a.speech_metrics.word_count > 0 else 0.0) for _, a in items if a.score.scored or a.speech_metrics.word_count == 0]
        if not points:  # nothing could be scored (judge down): no verdict for this topic
            continue
        score = round(sum(points) / len(points))
        missed = Counter(p for _, a in items if a.speech_metrics.word_count > 0 for p in a.score.missed_points)
        results.append(VivaTopicResult(
            topic=topic, asked=len(items), answered=sum(1 for _, a in items if a.speech_metrics.word_count > 0), score=score,
            status=status_for(score), missed_points=[p for p, _ in missed.most_common(6)], question_ids=[q.id for q, _ in items],
        ))
    results.sort(key=lambda r: (r.score, r.topic))
    covered = {r.topic for r in results}
    return VivaSummary(
        course=str(course_id), course_name=name, topics=results, not_covered=[t for t in all_topics if t not in covered],
        strongest=results[-1].topic if results else None, weakest=results[0].topic if results else None,
    )