
"""Reads skills and project names from a PDF or DOCX CV (owner: Member 2). Rule based, no AI."""
import io
import re
from datetime import date

from docx import Document
from pypdf import PdfReader

from ..schemas import ExperienceEntry, Role

SKILLS = [
    "Python", "Java", "JavaScript", "TypeScript", "C++", "C#", "PHP", "Kotlin", "Swift", "Dart",
    "HTML", "CSS", "React", "React Native", "Next.js", "Angular", "Vue", "Node.js", "Express",
    "Django", "Flask", "FastAPI", "Spring Boot", "Laravel", "Flutter", "Android",
    "SQL", "MySQL", "PostgreSQL", "MongoDB", "Firebase", "Supabase", "Redis",
    "Git", "Docker", "Kubernetes", "Linux", "AWS", "Azure",
    "Machine learning", "Deep learning", "TensorFlow", "PyTorch", "Pandas", "NumPy",
    "Statistics", "Power BI", "Tableau", "Excel", "Networking", "OOP", "REST API",
    "Web Development", "Web Design", "Graphic Design", "Public Speaking", "Creative Writing",
    "Communication", "Leadership",
]

ALIASES = {
    "JavaScript": ["js", "es6"],
    "TypeScript": ["ts"],
    "PostgreSQL": ["postgres", "psql"],
    "MongoDB": ["mongo"],
    "Node.js": ["node", "nodejs"],
    "React": ["reactjs", "react.js"],
    "Vue": ["vuejs", "vue.js"],
    "Next.js": ["nextjs"],
    "Express": ["express.js", "expressjs"],
    "Spring Boot": ["springboot"],
    "Machine learning": ["ml"],
    "Kubernetes": ["k8s"],
    "REST API": ["rest apis", "restful", "restful api", "restful apis"],
    "AWS": ["amazon web services"],
    "C++": ["cpp"],
    "Power BI": ["powerbi"],
    "Excel": ["ms excel", "microsoft excel"],
    "Git": ["github", "gitlab"],
}


def _pattern(terms: list[str]) -> re.Pattern:
    alternatives = "|".join(re.escape(t) for t in sorted(terms, key=len, reverse=True))
    return re.compile(rf"(?<![a-z0-9])(?:{alternatives})(?![a-z0-9+#])", re.I)


SKILL_PATTERNS = {s: _pattern([s.lower(), *ALIASES.get(s, [])]) for s in SKILLS}

ROLE_HINTS = {
    Role.ai_ml: {"Machine learning", "Deep learning", "TensorFlow", "PyTorch", "NumPy"},
    Role.data_analyst: {"SQL", "Excel", "Power BI", "Tableau", "Statistics", "Pandas"},
    Role.developer: {
        "JavaScript", "TypeScript", "Java", "C++", "C#", "PHP", "Kotlin", "Swift", "Dart",
        "HTML", "CSS", "React", "React Native", "Next.js", "Angular", "Vue", "Node.js",
        "Express", "Django", "Flask", "FastAPI", "Spring Boot", "Laravel", "Flutter",
        "Android", "REST API", "OOP", "Git",
    },
    Role.it: {"Networking", "Linux", "AWS", "Azure", "Docker", "Kubernetes"},
}

PROJECT_HEADING = re.compile(
    r"^(personal |academic |selected |key )?projects?( experience)?\s*:?$", re.I
)

# Accept headings such as:
# Skills, Skill, Key Skills, Major Skills, Technical Skills,
# Core Competencies, Programming Skills, Areas of Proficiency,
# Skills & Proficiencies, etc.
SKILL_HEADING = re.compile(
    r"^(?:(?:[\w&/+()-]+)\s+){0,7}"
    r"(?:skills?|proficiencies|competencies|expertise)"
    r"(?:\s*(?:&|and)\s*(?:skills?|proficiencies|competencies|tools|technologies))?"
    r"\s*:?$",
    re.I,
)

NEXT_HEADING = re.compile(
    r"^(work experience|experience|employment|education|(technical )?skills|"
    r"achievements|awards|certifications?|publications|research|activities|"
    r"extracurricular.*|languages|interests|references|projects?)\s*:?$",
    re.I,
)

NOT_A_TITLE = re.compile(r"^(tech|technolog|tools|stack|github|link|live|demo|http|www)", re.I)

ROLE_TITLE = re.compile(
    r"^([a-z&/-]+ ){0,3}(secretary|president|coordinator|organi[sz]er|member|intern|"
    r"developer|engineer|volunteer|ambassador|lead|assistant|officer|designer|tutor)$",
    re.I,
)

BULLETS = ("•", "-", "–", "*", "▪", "●", "○", "◦", "\uf0b7")


def extract_text(data: bytes, ext: str) -> str:
    """Plain text of the CV. Raises an exception if the file is damaged."""
    if ext == ".pdf":
        return "\n".join(page.extract_text() or "" for page in PdfReader(io.BytesIO(data)).pages)

    doc = Document(io.BytesIO(data))
    lines = []

    for p in doc.paragraphs:
        bullet = "• " if p.style.name.startswith("List") else ""
        lines.append(bullet + p.text)

    for table in doc.tables:
        for row in table.rows:
            lines.extend(cell.text for cell in row.cells)

    return "\n".join(lines)


def find_skills(text: str) -> list[str]:
    return [s for s, rx in SKILL_PATTERNS.items() if rx.search(text)]


def find_roles(text: str) -> list[str]:
    """Position titles such as 'Organizing Secretary'."""
    roles = []

    for raw in text.splitlines():
        line = " ".join(raw.split())

        if ROLE_TITLE.match(line):
            name = line.title() if line.isupper() else line

            if name not in roles:
                roles.append(name)

    return sorted(roles, key=lambda r: r.lower() == "general member")


SEPARATOR = re.compile(r"\s[-–—]\s|\s*[|:(,;]\s*|\t")


def find_project_details(text: str, limit: int = 3) -> list[dict]:
    """Projects under a Projects heading: name, summary and technologies."""
    projects, inside = [], False

    for raw in text.splitlines():
        line = raw.strip()

        if PROJECT_HEADING.match(line):
            inside = True
            continue

        if not inside or not line:
            continue

        if NEXT_HEADING.match(line):
            break

        is_body = (
            line.startswith(BULLETS)
            or NOT_A_TITLE.match(line)
            or line[0].islower()
            or line.endswith(".")
        )

        if not is_body:
            parts = SEPARATOR.split(line, maxsplit=1)
            name = parts[0].strip()

            if 2 < len(name) <= 60 and all(p["name"] != name for p in projects):
                projects.append({
                    "name": name,
                    "lines": [parts[1].strip() if len(parts) > 1 else ""],
                })
                continue

        if projects:
            projects[-1]["lines"].append(line)

    details = []

    for p in projects[:limit]:
        lines = [
            line.lstrip("".join(BULLETS) + " ").strip()
            for line in p["lines"]
        ]
        summary = next(
            (line for line in lines if len(line.split()) >= 3 and not NOT_A_TITLE.match(line)),
            "",
        )

        details.append({
            "name": p["name"],
            "summary": summary[:160],
            "tech": find_skills(" ".join(lines)),
        })

    return details


def find_projects(text: str, limit: int = 3) -> list[str]:
    names = [p["name"] for p in find_project_details(text, limit)]
    return (names or find_roles(text))[:limit]


# ---------- sections, years, confidence, education, role

SECTION_HEADINGS = {
    "experience": re.compile(
        r"^((work|professional) )?(experience|employment( history)?)\s*:?$", re.I
    ),
    "education": re.compile(
        r"^(education( background)?|academic (background|qualifications?))\s*:?$", re.I
    ),
}


def is_skill_heading(line: str) -> bool:
    return bool(SKILL_HEADING.fullmatch(" ".join(line.split())))


def split_sections(text: str) -> dict[str, str]:
    """Split CV text into top, skills, experience, education, projects and other sections."""
    sections: dict[str, list[str]] = {"top": []}
    current = "top"

    for raw in text.splitlines():
        line = raw.strip()

        if PROJECT_HEADING.match(line):
            name = "projects"
        elif is_skill_heading(line):
            name = "skills"
        else:
            name = next(
                (key for key, pattern in SECTION_HEADINGS.items() if pattern.match(line)),
                None,
            )

        if not name and NEXT_HEADING.match(line):
            name = "other"

        if name:
            current = name
            sections.setdefault(name, [])
        else:
            sections[current].append(raw)

    return {key: "\n".join(value) for key, value in sections.items()}


def extract_skill_entries(text: str) -> list[str]:
    """
    Extract every entry from the CV's Skills/Proficiency section.

    Does not restrict entries to the predefined SKILLS vocabulary.
    Supports bullets, separate lines, comma-separated lists,
    semicolon-separated lists and pipe-separated lists.
    """
    sections = split_sections(text)
    skills_section = sections.get("skills", "")

    if not skills_section.strip():
        return []

    entries = []
    seen = set()

    for raw in skills_section.splitlines():
        line = raw.strip()

        if not line:
            continue

        # Remove common bullet characters and numbering.
        line = re.sub(r"^\s*(?:[-*•▪●○◦]|\d+[.)])\s*", "", line).strip()

        if not line:
            continue

        # Handle labels such as "Programming: Python, Java".
        if ":" in line:
            label, remainder = line.split(":", 1)

            if len(label.split()) <= 5 and remainder.strip():
                line = remainder.strip()

        # Split common list formats while preserving multi-word skill names.
        parts = re.split(r"\s*[,;|]\s*", line)

        for part in parts:
            skill = part.strip(" \t-–—•")
            skill = re.sub(r"\s+", " ", skill)

            if not skill:
                continue

            normalized = skill.casefold()

            if normalized not in seen:
                seen.add(normalized)
                entries.append(skill)

    return entries


MONTHS = {
    m: i for i, m in enumerate(
        ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"],
        1,
    )
}

_MON = r"(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?"

DATE_RANGE = re.compile(
    rf"(?:(?P<m1>{_MON})\s+)?(?P<y1>(?:19|20)\d\d)(?:\s*[-–—]\s*|\s+to\s+)"
    rf"(?:(?:(?P<m2>{_MON})\s+)?(?P<y2>(?:19|20)\d\d)|"
    rf"(?P<now>present|current|now|ongoing|till date|to date))",
    re.I,
)

STATED_YEARS = re.compile(
    r"(\d+(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?)\s+(?:of\s+)?"
    r"(?:(?:professional|work|industry|relevant|hands-on)\s+)?experience",
    re.I,
)


def _month(year: int, month: int) -> int:
    return year * 12 + month - 1


def years_from_dates(text: str, today: date | None = None) -> float:
    """Total time covered by date ranges. Overlapping ranges count once."""
    today = today or date.today()
    now = _month(today.year, today.month)
    spans = []

    for match in DATE_RANGE.finditer(text):
        start = _month(
            int(match["y1"]),
            MONTHS[match["m1"][:3].lower()] if match["m1"] else 1,
        )

        if match["now"]:
            end = now
        else:
            end = _month(
                int(match["y2"]),
                MONTHS[match["m2"][:3].lower()] if match["m2"] else 12,
            )

        end = min(end, now)

        if end >= start:
            spans.append((start, end))

    total, cur_start, cur_end = 0, None, None

    for start, end in sorted(spans):
        if cur_end is None or start > cur_end + 1:
            if cur_end is not None:
                total += cur_end - cur_start + 1

            cur_start, cur_end = start, end
        else:
            cur_end = max(cur_end, end)

    if cur_end is not None:
        total += cur_end - cur_start + 1

    return total / 12


def find_years(text: str) -> float:
    """Years of work experience from dates or a stated duration."""
    sections = split_sections(text)

    if sections.get("experience", "").strip():
        scope = sections["experience"]
    else:
        scope = "\n".join(
            value for key, value in sections.items()
            if key not in ("education", "projects", "skills")
        )

    stated = max(
        (float(value) for value in STATED_YEARS.findall(text)),
        default=0.0,
    )

    return round(min(max(years_from_dates(scope), stated), 40), 1)


def skill_confidences(text: str) -> list[tuple[str, float]]:
    """
    Return skills found in the CV.

    Known skills retain their existing confidence calculation.
    Every entry under a detected Skills/Proficiency section is also
    included, even if it is not in the predefined vocabulary.
    """
    sections = split_sections(text)
    skills_text = sections.get("skills", "")
    projects_text = sections.get("projects", "")

    found: dict[str, float] = {}

    # Existing vocabulary-based detection and confidence calculation.
    for name, rx in SKILL_PATTERNS.items():
        mentions = len(rx.findall(text))

        if not mentions:
            continue

        confidence = 0.5 + min(mentions - 1, 2) * 0.05

        if rx.search(skills_text):
            confidence += 0.2

        if rx.search(projects_text):
            confidence += 0.15

        found[name.casefold()] = (
            name,
            round(min(confidence, 0.95), 2),
        )

    # Add everything explicitly listed in the Skills/Proficiency section.
    for entry in extract_skill_entries(text):
        key = entry.casefold()

        # Aliases (Postgres, JS, ML...) are already counted under the real skill name.
        if any(rx.fullmatch(entry.strip()) for rx in SKILL_PATTERNS.values()):
            continue

        # Avoid duplicate entries where a known skill was already detected.
        if key not in found:
            found[key] = (entry, 0.7)

    return sorted(found.values(), key=lambda item: -item[1])


DEGREE = re.compile(
    r"\b(ph\.?d|b\.?sc|m\.?sc|bba|mba|b\.?tech|m\.?tech|"
    r"bachelor|master|diploma|hsc|ssc)\b",
    re.I,
)


def find_education(text: str) -> str | None:
    """First line that names a degree, preferably inside the Education section."""
    section = split_sections(text).get("education", "")

    for source in (section, text):
        for raw in source.splitlines():
            line = " ".join(raw.split())

            if DEGREE.search(line):
                return line[:120]

    return None


def find_experience(text: str, limit: int = 3) -> list[ExperienceEntry]:
    """Role and organization pairs from the Experience section, e.g. 'Intern, ABC Ltd  Jan 2024 - Jun 2024'."""
    section = split_sections(text).get("experience", "")
    entries: list[ExperienceEntry] = []

    for raw in section.splitlines():
        line = DATE_RANGE.sub(" ", raw)
        line = " ".join(line.replace("|", ",").split()).strip(" ,-–—•*")

        if not line or line.startswith(("-", "•", "*")) or len(line) > 120:
            continue

        parts = re.split(r"\s*,\s*|\s+at\s+|\s+[-–—]\s+|\s+@\s+", line, maxsplit=1, flags=re.I)

        if len(parts) == 2 and parts[0].strip() and parts[1].strip():
            entries.append(ExperienceEntry(role=parts[0].strip(), org=parts[1].strip()))

        if len(entries) >= limit:
            break

    return entries


def find_education_gap(text: str) -> float:
    """Largest gap in years between consecutive education periods (0 when there is none)."""
    section = split_sections(text).get("education", "")
    periods = sorted(
        (int(m["y1"]), int(m["y2"]))
        for m in DATE_RANGE.finditer(section)
        if m["y2"]
    )
    gaps = [
        nxt[0] - prev[1] - 1
        for prev, nxt in zip(periods, periods[1:])
        if nxt[0] - prev[1] - 1 > 0
    ]

    return float(max(gaps, default=0))


def detect_role(skills: list[str]) -> Role | None:
    """Guess the interview role from recognized skills."""
    if not skills:
        return None

    hits = {
        role: len(set(skills) & hint)
        for role, hint in ROLE_HINTS.items()
    }

    best = max(hits.values())

    if best == 0:
        return Role.developer

    return next(
        role
        for role in (Role.ai_ml, Role.data_analyst, Role.developer, Role.it)
        if hits[role] == best
    )
