"""Reads skills and project names from a PDF or DOCX CV (owner: Member 2). Rule based, no AI."""
import io
import re
from datetime import date

from docx import Document
from pypdf import PdfReader

from ..schemas import Role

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

# Other ways a CV writes the same skill. Keys are the names in SKILLS.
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

# Which skills point to which interview role (used to guess the CV's role).
ROLE_HINTS = {
    Role.ai_ml: {"Machine learning", "Deep learning", "TensorFlow", "PyTorch", "NumPy"},
    Role.data_analyst: {"SQL", "Excel", "Power BI", "Tableau", "Statistics", "Pandas"},
    Role.developer: {
        "JavaScript", "TypeScript", "Java", "C++", "C#", "PHP", "Kotlin", "Swift", "Dart", "HTML", "CSS",
        "React", "React Native", "Next.js", "Angular", "Vue", "Node.js", "Express", "Django", "Flask",
        "FastAPI", "Spring Boot", "Laravel", "Flutter", "Android", "REST API", "OOP", "Git",
    },
    Role.it: {"Networking", "Linux", "AWS", "Azure", "Docker", "Kubernetes"},
}

PROJECT_HEADING = re.compile(r"^(personal |academic |selected |key )?projects?( experience)?\s*:?$", re.I)
NEXT_HEADING = re.compile(
    r"^(work experience|experience|employment|education|(technical )?skills|achievements|awards|"
    r"certifications?|publications|research|activities|extracurricular.*|languages|interests|references)\s*:?$",
    re.I,
)
NOT_A_TITLE = re.compile(r"^(tech|technolog|tools|stack|github|link|live|demo|http|www)", re.I)
ROLE_TITLE = re.compile(
    r"^([a-z&/-]+ ){0,3}(secretary|president|coordinator|organi[sz]er|member|intern|developer|engineer|"
    r"volunteer|ambassador|lead|assistant|officer|designer|tutor)$",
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
        # Word's automatic bullets are not part of the text, so mark them here.
        bullet = "• " if p.style.name.startswith("List") else ""
        lines.append(bullet + p.text)
    for table in doc.tables:
        for row in table.rows:
            lines.extend(cell.text for cell in row.cells)
    return "\n".join(lines)


def find_skills(text: str) -> list[str]:
    return [s for s, rx in SKILL_PATTERNS.items() if rx.search(text)]


def find_roles(text: str) -> list[str]:
    """Position titles such as "Organizing Secretary", for CVs without a Projects section."""
    roles = []
    for raw in text.splitlines():
        line = " ".join(raw.split())
        if ROLE_TITLE.match(line):
            name = line.title() if line.isupper() else line
            if name not in roles:
                roles.append(name)
    # "General Member" says the least about the candidate, so it goes last.
    return sorted(roles, key=lambda r: r.lower() == "general member")


SEPARATOR = re.compile(r"\s[-–—]\s|\s*[|:(,;]\s*|\t")


def find_project_details(text: str, limit: int = 3) -> list[dict]:
    """Projects under a "Projects" heading: name, one-line summary and the skills named in them."""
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
        is_body = line.startswith(BULLETS) or NOT_A_TITLE.match(line) or line[0].islower() or line.endswith(".")
        if not is_body:
            parts = SEPARATOR.split(line, maxsplit=1)
            name = parts[0].strip()
            if 2 < len(name) <= 60 and all(p["name"] != name for p in projects):
                projects.append({"name": name, "lines": [parts[1].strip() if len(parts) > 1 else ""]})
                continue
        if projects:
            projects[-1]["lines"].append(line)

    details = []
    for p in projects[:limit]:
        lines = [l.lstrip("".join(BULLETS) + " ").strip() for l in p["lines"]]
        summary = next((l for l in lines if len(l.split()) >= 3 and not NOT_A_TITLE.match(l)), "")
        details.append({"name": p["name"], "summary": summary[:160], "tech": find_skills(" ".join(lines))})
    return details


def find_projects(text: str, limit: int = 3) -> list[str]:
    """Project names, or position titles if the CV has no Projects section."""
    names = [p["name"] for p in find_project_details(text, limit)]
    return (names or find_roles(text))[:limit]


# ---------- sections, years, confidence, education, role

SECTION_HEADINGS = {
    "skills": re.compile(r"^(technical |key |core )?skills( (&|and) tools)?\s*:?$", re.I),
    "experience": re.compile(r"^((work|professional) )?(experience|employment( history)?)\s*:?$", re.I),
    "education": re.compile(r"^(education( background)?|academic (background|qualifications?))\s*:?$", re.I),
}


def split_sections(text: str) -> dict[str, str]:
    """Text of each CV section: top, skills, experience, education, projects, other."""
    sections: dict[str, list[str]] = {"top": []}
    current = "top"
    for raw in text.splitlines():
        line = raw.strip()
        name = "projects" if PROJECT_HEADING.match(line) else None
        if not name:
            name = next((k for k, rx in SECTION_HEADINGS.items() if rx.match(line)), None)
        if not name and NEXT_HEADING.match(line):
            name = "other"
        if name:
            current = name
            sections.setdefault(name, [])
        else:
            sections[current].append(raw)
    return {k: "\n".join(v) for k, v in sections.items()}


MONTHS = {m: i for i, m in enumerate(["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], 1)}
_MON = r"(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?"
DATE_RANGE = re.compile(
    rf"(?:(?P<m1>{_MON})\s+)?(?P<y1>(?:19|20)\d\d)(?:\s*[-–—]\s*|\s+to\s+)"
    rf"(?:(?:(?P<m2>{_MON})\s+)?(?P<y2>(?:19|20)\d\d)|(?P<now>present|current|now|ongoing|till date|to date))",
    re.I,
)
STATED_YEARS = re.compile(
    r"(\d+(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?)\s+(?:of\s+)?(?:(?:professional|work|industry|relevant|hands-on)\s+)?experience",
    re.I,
)


def _month(year: int, month: int) -> int:
    return year * 12 + month - 1


def years_from_dates(text: str, today: date | None = None) -> float:
    """Total time covered by date ranges such as "Jan 2024 - Jun 2024" or "2022 - Present". Overlaps count once."""
    today = today or date.today()
    now = _month(today.year, today.month)
    spans = []
    for m in DATE_RANGE.finditer(text):
        start = _month(int(m["y1"]), MONTHS[m["m1"][:3].lower()] if m["m1"] else 1)
        if m["now"]:
            end = now
        else:
            end = _month(int(m["y2"]), MONTHS[m["m2"][:3].lower()] if m["m2"] else 12)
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
    """Years of work experience: dates in the Experience section, or a stated "3 years of experience"."""
    sections = split_sections(text)
    if sections.get("experience", "").strip():
        scope = sections["experience"]
    else:  # no Experience heading: use everything except education and projects
        scope = "\n".join(v for k, v in sections.items() if k not in ("education", "projects"))
    stated = max((float(x) for x in STATED_YEARS.findall(text)), default=0.0)
    return round(min(max(years_from_dates(scope), stated), 40), 1)


def skill_confidences(text: str) -> list[tuple[str, float]]:
    """(skill, confidence) for every skill found, strongest first.

    0.5 for being mentioned, +0.2 if it is in the Skills section, +0.15 if it is used in a project,
    +0.05 for each extra mention (up to two). Capped at 0.95.
    """
    sections = split_sections(text)
    skills_text, projects_text = sections.get("skills", ""), sections.get("projects", "")
    found = []
    for name, rx in SKILL_PATTERNS.items():
        mentions = len(rx.findall(text))
        if not mentions:
            continue
        conf = 0.5 + min(mentions - 1, 2) * 0.05
        if rx.search(skills_text):
            conf += 0.2
        if rx.search(projects_text):
            conf += 0.15
        found.append((name, round(min(conf, 0.95), 2)))
    return sorted(found, key=lambda x: -x[1])


DEGREE = re.compile(r"\b(ph\.?d|b\.?sc|m\.?sc|bba|mba|b\.?tech|m\.?tech|bachelor|master|diploma|hsc|ssc)\b", re.I)


def find_education(text: str) -> str | None:
    """First line that names a degree, preferably inside the Education section."""
    section = split_sections(text).get("education", "")
    for source in (section, text):
        for raw in source.splitlines():
            line = " ".join(raw.split())
            if DEGREE.search(line):
                return line[:120]
    return None


def detect_role(skills: list[str]) -> Role | None:
    """The interview role whose skills the CV matches most. Ties go to AI/ML, Data Analyst, Developer, IT."""
    if not skills:
        return None
    hits = {role: len(set(skills) & hint) for role, hint in ROLE_HINTS.items()}
    best = max(hits.values())
    if best == 0:
        return Role.developer
    return next(r for r in (Role.ai_ml, Role.data_analyst, Role.developer, Role.it) if hits[r] == best)