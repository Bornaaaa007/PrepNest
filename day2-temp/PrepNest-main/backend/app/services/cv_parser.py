"""Reads skills and project names from a PDF or DOCX CV (owner: Member 2). Rule based, no AI."""
import io
import re

from docx import Document
from pypdf import PdfReader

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
    low = text.lower()
    return [
        s for s in SKILLS
        if re.search(rf"(?<![a-z0-9]){re.escape(s.lower())}(?![a-z0-9+#])", low)
    ]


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


def find_projects(text: str, limit: int = 3) -> list[str]:
    """Short title lines under a "Projects" heading, or position titles if there are none."""
    names, inside = [], False
    for raw in text.splitlines():
        line = raw.strip()
        if PROJECT_HEADING.match(line):
            inside = True
            continue
        if not inside or not line:
            continue
        if NEXT_HEADING.match(line):
            break
        if line.startswith(BULLETS) or NOT_A_TITLE.match(line) or line[0].islower() or line.endswith("."):
            continue
        name = re.split(r"\s[-–—]\s|\s*[|:(,;]\s*|\t", line)[0].strip()
        if 2 < len(name) <= 60 and name not in names:
            names.append(name)
    return (names or find_roles(text))[:limit]