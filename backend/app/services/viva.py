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

# id -> (CSV course name, topics). Topic names are also the labels in the report; the CSV may only use these.
_COURSES: list[tuple[str, str, list[str]]] = [
    ("c", "Structured Programming (C)", ["Basics and data types", "Control flow", "Functions and recursion", "Pointers and arrays", "Strings", "Structures and unions", "Memory management", "Preprocessor", "File handling", "Operators and bitwise"]),
    ("oop", "Object Oriented Programming", ["Classes and objects", "Constructors and object lifecycle", "Encapsulation and access control", "Inheritance", "Polymorphism", "Abstraction and interfaces", "Exception handling", "Design principles and patterns"]),
    ("ds", "Data Structures", ["Arrays and linked lists", "Stacks and queues", "Trees and BST", "Heaps and priority queues", "Hashing", "Graphs", "Complexity basics"]),
    ("algo", "Algorithms", ["Complexity analysis", "Sorting", "Searching", "Divide and conquer", "Greedy", "Dynamic programming", "Graph algorithms", "Recursion and backtracking"]),
    ("dbms", "Database Management Systems", ["ER model and design", "Relational model and keys", "SQL", "Normalization", "Transactions and ACID", "Concurrency control", "Indexing and storage", "NoSQL and distributed databases"]),
    ("os", "Operating Systems", ["Processes and threads", "CPU scheduling", "Synchronization", "Deadlocks", "Memory management", "Virtual memory", "File systems", "System calls and I/O"]),
    ("net", "Computer Networks", ["Network models (OSI, TCP/IP)", "Physical and data link", "IP addressing and subnetting", "Routing", "Transport layer (TCP, UDP)", "Application layer (HTTP, DNS, email)", "Network security"]),
    ("se", "Software Engineering", ["Process models and SDLC", "Agile and Scrum", "Requirements engineering", "Design and UML", "Testing", "Version control and maintenance", "Project management and estimation"]),
]
COURSE_IDS = [c[0] for c in _COURSES]
_BY_ID = {c[0]: c for c in _COURSES}


def course_info(course_id: str) -> Optional[tuple[str, str, list[str]]]:
    return _BY_ID.get(course_id)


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
    name = _BY_ID[course_id][1]
    return [r for r in load_rows().values() if r["course"] == name]


def is_code(row: dict) -> bool:
    return "\n" in row["question_text"]


def list_courses() -> list[VivaCourse]:
    out = []
    for cid, name, topics in _COURSES:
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
    _, name, _topics = _BY_ID[course_id]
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
    info = _BY_ID.get(course_id)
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
