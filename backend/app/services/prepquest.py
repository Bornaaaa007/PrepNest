"""PrepQuest problem list (backend/app/data/prepquest_problems.csv) and the "Practice next" picks.

Problems are links only: titles, URLs and tags. No problem text is stored. See prepquest.md for the contract.
"""
import csv
from functools import lru_cache
from pathlib import Path
from typing import Optional
from urllib.parse import urlparse

from ..schemas import Report

CSV_PATH = Path(__file__).resolve().parent.parent / "data" / "prepquest_problems.csv"

DIFFICULTIES = ("easy", "medium", "hard")
PLATFORMS = ("LeetCode", "Codeforces")
ALLOWED_HOSTS = ("leetcode.com", "codeforces.com")
TOPICS = (
    "arrays", "strings", "hashing", "two-pointers", "sliding-window", "stack", "linked-list", "trees",
    "graphs", "binary-search", "sorting", "greedy", "dynamic-programming", "math", "sql",
)
ROLES = ("Developer", "IT", "Data Analyst", "AI/ML", "Product Manager")
LIST_FIELDS = ("topics", "suggested_roles", "companies")


def _split(value: str) -> list[str]:
    return [v.strip() for v in (value or "").split("|") if v.strip()]


@lru_cache(maxsize=1)
def all_problems() -> tuple[dict, ...]:
    """Every problem, in CSV order, with list fields as lists. Read once."""
    out = []
    with open(CSV_PATH, encoding="utf-8-sig", newline="") as f:
        for row in csv.DictReader(f):
            p = {k: (v or "").strip() for k, v in row.items()}
            for k in LIST_FIELDS:
                p[k] = _split(p[k])
            out.append(p)
    return tuple(out)


@lru_cache(maxsize=1)
def by_id() -> dict[str, dict]:
    return {p["id"]: p for p in all_problems()}


def validate(problems) -> list[str]:
    """Problems that break the contract, as readable lines. Empty = the CSV is fine. Used by the tests."""
    errors, seen = [], set()
    for p in problems:
        pid = p.get("id", "")
        if pid in seen:
            errors.append(f"{pid}: duplicate id")
        seen.add(pid)
        if not (1 <= len(pid) <= 80) or not (pid.startswith("lc-") or pid.startswith("cf-")):
            errors.append(f"{pid}: id must start with lc- or cf- and be 1 to 80 characters")
        host = (urlparse(p.get("url", "")).hostname or "").lower()
        if urlparse(p.get("url", "")).scheme != "https" or host not in ALLOWED_HOSTS:
            errors.append(f"{pid}: url must be https on leetcode.com or codeforces.com")
        if p.get("platform") not in PLATFORMS:
            errors.append(f"{pid}: platform must be LeetCode or Codeforces")
        if p.get("platform") == "LeetCode" and pid.startswith("lc-"):
            if p["url"] != f"https://leetcode.com/problems/{pid[3:]}/":
                errors.append(f"{pid}: url does not match the id's slug")
        if p.get("difficulty") not in DIFFICULTIES:
            errors.append(f"{pid}: difficulty must be easy, medium or hard")
        if not p.get("topics") or any(t not in TOPICS for t in p["topics"]):
            errors.append(f"{pid}: topics must come from the topic list")
        if not p.get("suggested_roles") or any(r not in ROLES for r in p["suggested_roles"]):
            errors.append(f"{pid}: suggested_roles must use the Role values")
        if not p.get("title") or not p.get("source"):
            errors.append(f"{pid}: title and source are required")
    return errors


def filter_problems(
    difficulty: Optional[str] = None, topic: Optional[str] = None, role: Optional[str] = None
) -> list[dict]:
    out = []
    for p in all_problems():
        if difficulty and p["difficulty"] != difficulty:
            continue
        if topic and topic not in p["topics"]:
            continue
        if role and role not in p["suggested_roles"]:
            continue
        out.append(p)
    return out


def topics_in(problems) -> list[str]:
    """Topics that occur in these problems, in the contract's topic order."""
    present = {t for p in problems for t in p["topics"]}
    return [t for t in TOPICS if t in present]


def counts(solved_ids) -> dict:
    """{easy: {solved, total}, medium: {...}, hard: {...}}. Unknown ids (problems removed from the CSV) are ignored."""
    solved_ids = set(solved_ids)
    out = {d: {"solved": 0, "total": 0} for d in DIFFICULTIES}
    for p in all_problems():
        out[p["difficulty"]]["total"] += 1
        if p["id"] in solved_ids:
            out[p["difficulty"]]["solved"] += 1
    return out


# ---------- "Practice next": weak interview answers -> problems by topic

# Question skill (from the question bank) -> PrepQuest topics. Matched on lower-case words in the skill name.
SKILL_TOPICS: list[tuple[str, tuple[str, ...]]] = [
    ("sql", ("sql",)),
    ("joins", ("sql",)),
    ("window functions", ("sql",)),
    ("aggregation", ("sql",)),
    ("indexing", ("sql",)),
    ("normalization", ("sql",)),
    ("transactions", ("sql",)),
    ("databases", ("sql",)),
    ("data modeling", ("sql",)),
    ("data warehousing", ("sql",)),
    ("etl", ("sql",)),
    ("data cleaning", ("sql",)),
    ("linked list", ("linked-list",)),
    ("binary search tree", ("trees",)),
    ("binary search", ("binary-search",)),
    ("tries", ("trees", "strings")),
    ("trees", ("trees",)),
    ("heaps", ("sorting",)),
    ("graphs", ("graphs",)),
    ("bfs", ("graphs",)),
    ("dfs", ("graphs",)),
    ("disjoint set", ("graphs",)),
    ("stacks", ("stack",)),
    ("queues", ("stack",)),
    ("hash", ("hashing",)),
    ("sliding window", ("sliding-window",)),
    ("two pointers", ("two-pointers",)),
    ("prefix sums", ("arrays",)),
    ("arrays", ("arrays",)),
    ("strings", ("strings",)),
    ("sorting", ("sorting",)),
    ("searching", ("binary-search",)),
    ("dynamic programming", ("dynamic-programming",)),
    ("recursion", ("dynamic-programming", "trees")),
    ("backtracking", ("arrays",)),
    ("greedy", ("greedy",)),
    ("bit manipulation", ("math",)),
    ("math", ("math",)),
    ("complexity", ("arrays", "sorting")),
    ("algorithms", ("arrays", "sorting")),
    ("data structures", ("arrays", "hashing")),
    ("problem solving", ("arrays", "hashing")),
    ("programming fundamentals", ("arrays", "strings")),
    ("pandas", ("sql",)),
    ("data exploration", ("sql",)),
    ("analytics", ("sql",)),
]

# When no weak answer maps to a topic, suggest the role's basics.
ROLE_DEFAULT_TOPICS = {
    "Developer": ("arrays", "hashing", "strings"),
    "AI/ML": ("arrays", "hashing", "dynamic-programming"),
    "Data Analyst": ("sql",),
    "IT": ("arrays", "strings"),
    "Product Manager": ("sql", "arrays"),
}

# Which levels to suggest first for each interview level.
LEVEL_DIFFICULTIES = {
    "junior": ("easy", "medium"),
    "mid": ("medium", "easy", "hard"),
    "senior": ("medium", "hard", "easy"),
}

WEAK_BELOW = 3.0  # an answer scoring under 3 of 5 counts as a weak area
MAX_PICKS = 5


def topics_for_skill(skill: Optional[str]) -> list[str]:
    """PrepQuest topics for one question skill, e.g. "Linked lists" -> ["linked-list"]. Empty if none fit."""
    out: list[str] = []
    for part in (skill or "").lower().replace(",", ";").split(";"):
        part = part.strip()
        if not part:
            continue
        for needle, topics in SKILL_TOPICS:
            if needle in part:
                out.extend(t for t in topics if t not in out)
                break
    return out


def weak_areas(report: Report) -> list[dict]:
    """Weak answers that map to a topic, weakest first: [{skill, score, topics}]."""
    weak = []
    for a in report.answers:
        if a.score.overall >= WEAK_BELOW:
            continue
        topics = topics_for_skill(a.question.skill)
        if topics:
            weak.append({"skill": a.question.skill, "score": a.score.overall, "topics": topics})
    weak.sort(key=lambda w: w["score"])
    return weak


def recommend(report: Report, limit: int = MAX_PICKS) -> dict:
    """Up to `limit` problems for the results page, each with a one-line reason."""
    role = getattr(report.role, "value", report.role)
    level = getattr(report.level, "value", report.level)
    order = LEVEL_DIFFICULTIES.get(level, DIFFICULTIES)
    weak = weak_areas(report)

    # (topic, reason) in priority order
    wanted: list[tuple[str, str]] = []
    for w in weak:
        for t in w["topics"]:
            if all(t != x for x, _ in wanted):
                wanted.append((t, f"You scored {w['score']:.1f} of 5 on a {w['skill']} question."))
    based_on = "weak_answers" if wanted else "role"
    if not wanted:
        for t in ROLE_DEFAULT_TOPICS.get(role, ROLE_DEFAULT_TOPICS["Developer"]):
            wanted.append((t, f"A common {t.replace('-', ' ')} problem for {role} interviews."))

    def candidates(topic: str) -> list[dict]:
        pool = [p for p in all_problems() if topic in p["topics"]]
        fits = [p for p in pool if role in p["suggested_roles"]] or pool
        rank = {d: i for i, d in enumerate(order)}
        return sorted(fits, key=lambda p: rank.get(p["difficulty"], len(order)))

    picks: list[dict] = []
    seen: set[str] = set()
    queues = [(reason, candidates(t)) for t, reason in wanted]
    # Round robin over the topics, so two weak areas both get problems.
    while len(picks) < limit and any(q for _, q in queues):
        for reason, q in queues:
            while q and q[0]["id"] in seen:
                q.pop(0)
            if q and len(picks) < limit:
                p = q.pop(0)
                seen.add(p["id"])
                picks.append({**p, "reason": reason})
    return {
        "report_id": report.report_id,
        "role": role,
        "based_on": based_on,
        "weak_topics": [t for t, _ in wanted] if based_on == "weak_answers" else [],
        "problems": picks,
    }
