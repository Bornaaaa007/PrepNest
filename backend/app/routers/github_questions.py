"""
PrepNest GitHub interview questions router.

- POST /github/sync: read the user's repos and save their digests in Supabase
- POST /interview-questions: build one question from the saved digests.
  No GitHub calls and no LLM: facts are pulled out of the digest with plain
  code and dropped into hand-written English and Bangla templates.
"""
import asyncio
import json
import os
import random
import re
import time
from datetime import datetime, timedelta, timezone
from urllib.parse import quote

import httpx
from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel, Field

router = APIRouter(tags=["GitHub interview questions"])

GITHUB_TOKEN = os.getenv("GITHUB_TOKEN", "").strip()
SUPABASE_URL = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
SUPABASE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()

MAX_REPOS = 3
MAX_SOURCE_FILES = 5
CHECK_HOURS = 24

DB_TYPE = {"deployment": "debugging"}

PREFIX_EN = "From your GitHub, "
PREFIX_BN = "আপনার GitHub থেকে, "

TOPICS = (
    "purpose",
    "difference",
    "database",
    "usability",
    "features",
    "deployment",
    "architecture",
    "stakeholders",
    "roles",
    "feature_how",
    "feature_why",
    "feature_db",
)

SOURCE_EXT = {
    ".py": "Python", ".js": "JavaScript", ".jsx": "React",
    ".ts": "TypeScript", ".tsx": "React TypeScript", ".java": "Java",
    ".kt": "Kotlin", ".dart": "Dart", ".c": "C", ".cpp": "C++",
    ".cs": "C#", ".go": "Go", ".rs": "Rust", ".php": "PHP",
    ".rb": "Ruby", ".swift": "Swift", ".ipynb": "Jupyter",
    ".html": "HTML",
}

MANIFESTS = {
    "package.json", "requirements.txt", "pubspec.yaml", "pom.xml",
    "build.gradle", "go.mod", "cargo.toml", "composer.json",
}

KEY_FILES = re.compile(
    r"schema|model|entit|database|migration|route|server|api|\.sql$|"
    r"\.prisma$|dockerfile|docker-compose|vercel\.json|render\.yaml|firebase",
    re.I,
)

SKIP = re.compile(
    r"(^|/)(node_modules|vendor|dist|build|venv|\.venv|tests?)/|"
    r"\.min\.|(^|/)\.env"
)

# ---------- Fact extraction settings

FRONTEND = {
    "react": "React", "next": "Next.js", "vue": "Vue",
    "@angular/core": "Angular", "svelte": "Svelte", "flutter": "Flutter",
}

BACKEND = {
    "fastapi": "FastAPI", "flask": "Flask", "django": "Django",
    "express": "Express", "@nestjs/core": "NestJS",
    "spring-boot-starter-web": "Spring Boot",
}

DATABASES = {
    "supabase": "Supabase", "@supabase/supabase-js": "Supabase",
    "firebase": "Firebase", "mongoose": "MongoDB", "mongodb": "MongoDB",
    "pymongo": "MongoDB", "prisma": "Prisma", "@prisma/client": "Prisma",
    "sqlalchemy": "SQLAlchemy", "psycopg2": "PostgreSQL",
    "psycopg2-binary": "PostgreSQL", "pg": "PostgreSQL", "mysql": "MySQL",
    "mysql2": "MySQL", "mysql-connector-python": "MySQL",
    "sqlite3": "SQLite", "sequelize": "Sequelize", "typeorm": "TypeORM",
}

TABLE_PATTERNS = [
    r"create\s+table\s+(?:if\s+not\s+exists\s+)?(?:\"?\w+\"?\.)?\"?(\w+)\"?",
    r"^\s*model\s+(\w+)\s*\{",
    r"^\s*class\s+(\w+)\s*\((?:db\.Model|models\.Model|Base|SQLModel|"
    r"Document|DeclarativeBase)\b",
    r"mongoose\.model\(\s*['\"](\w+)",
    r"sequelize\.define\(\s*['\"](\w+)",
    r"__tablename__\s*=\s*['\"](\w+)",
]

NOT_TABLES = {
    "base", "model", "models", "table", "index", "init", "__init__",
    "schema", "schemas", "database", "db", "session", "config", "types",
}

ENTITY_FILE = re.compile(
    r"(?:^|/)(?:models?|entities|schemas?)/([A-Za-z0-9_\-]+)"
    r"\.(?:py|js|ts|java|kt|dart|cs|go|rb|php)$"
)

FEATURE_DIR = re.compile(
    r"(?:^|/)(?:pages?|views?|screens?|routes?|routers?|controllers?|"
    r"features?|modules?|components?)/([^/.]+)"
)

ROUTE = re.compile(
    r"(?:\.(?:get|post|put|patch|delete)\(|path=\{?)\s*[\"'](/[^\"']*)[\"']"
)

NOISE = {
    "index", "app", "main", "utils", "util", "helpers", "helper", "common",
    "layout", "layouts", "header", "footer", "navbar", "sidebar", "button",
    "buttons", "modal", "card", "cards", "config", "constants", "types",
    "hooks", "context", "components", "assets", "styles", "style", "router",
    "routes", "route", "test", "tests", "base", "shared", "ui", "icons",
    "loader", "spinner", "wrapper", "provider", "providers", "protected",
    "private", "not found", "error", "init", "api", "lib", "services",
    "service", "store", "theme", "root", "default", "health", "docs",
    "openapi", "static", "favicon", "public", "private route", "input",
    "form", "list", "item", "page", "pages", "view", "views", "screen",
    "screens", "controller", "controllers", "model", "models", "schema",
    "schemas", "dependencies", "deps", "settings", "security", "core",
}

HEADING_NOISE = re.compile(
    r"install|usage|licen[sc]e|contribut|getting started|tech stack|"
    r"prerequisit|set ?up|screenshot|table of contents|clone|author|"
    r"contact|acknowledg|demo|built with|project structure|folder|"
    r"requirement|environment|badge|about|introduction|overview|roadmap|"
    r"deploy|team|support|running|how to|^features?\b|^\d",
    re.I,
)

ROLE_WORDS = (
    "admin", "student", "teacher", "instructor", "customer", "seller",
    "buyer", "doctor", "patient", "employee", "driver", "recruiter",
    "candidate", "organizer", "moderator", "vendor", "tutor", "mentor",
    "librarian", "cashier",
)

HOST_FILES = (
    ("vercel.json", "Vercel"),
    ("render.yaml", "Render"),
    ("netlify.toml", "Netlify"),
    ("firebase.json", "Firebase Hosting"),
    ("fly.toml", "Fly.io"),
    ("procfile", "Heroku"),
)

HOST_WORDS = {
    "vercel": "Vercel", "netlify": "Netlify", "heroku": "Heroku",
    "railway": "Railway", "aws": "AWS", "azure": "Azure",
    "cloudflare": "Cloudflare", "render.com": "Render",
}

# Last repo and topic used per user, so the next interview gets different ones.
last_repo: dict = {}
last_topic: dict = {}


class InterviewBody(BaseModel):
    role: str = ""
    level: str = "fresher"
    count: int = Field(1, ge=1, le=8)


class GithubSyncBody(BaseModel):
    profile: str


# ---------- Database (Supabase REST)


def now():
    return datetime.now(timezone.utc).isoformat()


def has_db():
    return bool(SUPABASE_URL and SUPABASE_KEY)


def service_headers():
    headers = {"apikey": SUPABASE_KEY}
    if SUPABASE_KEY.startswith("eyJ"):
        headers["Authorization"] = f"Bearer {SUPABASE_KEY}"
    return headers


async def db(client, method, table, params=None, body=None):
    response = await client.request(
        method,
        f"{SUPABASE_URL}/rest/v1/{table}",
        params=params,
        json=body,
        headers={
            **service_headers(),
            "Prefer": "return=representation",
        },
    )
    response.raise_for_status()
    return response.json()


async def db_user_id(client, token):
    """Verify login token and find/create the matching public.users row."""
    response = await client.get(
        f"{SUPABASE_URL}/auth/v1/user",
        headers={
            "apikey": SUPABASE_KEY,
            "Authorization": f"Bearer {token}",
        },
    )

    if response.status_code in (401, 403):
        raise HTTPException(401, "Login expired. Sign in again.")

    response.raise_for_status()
    auth = response.json()

    column, value = (
        ("email", auth["email"])
        if auth.get("email")
        else ("phone", auth.get("phone"))
    )

    if not value:
        raise HTTPException(400, "This account has no email or phone.")

    rows = await db(
        client,
        "GET",
        "users",
        {column: f"eq.{value}", "select": "id"},
    )

    if not rows:
        name = (auth.get("user_metadata") or {}).get("name") or value
        rows = await db(
            client,
            "POST",
            "users",
            body={column: value, "name": name},
        )

    return rows[0]["id"]


async def get_account(client, user_id):
    rows = await db(
        client,
        "GET",
        "github_accounts",
        {"user_id": f"eq.{user_id}"},
    )
    return rows[0] if rows else None


async def load_saved_digests(client, account):
    repos = await db(
        client,
        "GET",
        "github_repos",
        {
            "github_account_id": f"eq.{account['id']}",
            "is_selected": "is.true",
        },
    )

    if not repos:
        return []

    by_id = {repo["id"]: repo for repo in repos}

    digests = await db(
        client,
        "GET",
        "repo_digests",
        {
            "repo_id": f"in.({','.join(map(str, by_id))})",
            "status": "eq.ready",
            "select": "id,repo_id,repo_pushed_at,digest_text,model",
            "order": "id.desc",
        },
    )

    latest = {}

    for digest in digests:
        latest.setdefault(digest["repo_id"], digest)

    saved = []

    for repo_id, digest in latest.items():
        try:
            info = json.loads(digest["digest_text"])
        except (ValueError, TypeError):
            continue

        if not isinstance(info, dict):
            continue

        info["repo"] = by_id[repo_id]["name"]
        info["description"] = by_id[repo_id].get("description") or ""
        info["language"] = by_id[repo_id].get("language")

        saved.append(info)

    return saved


async def set_account(client, user_id, username, **fields):
    row = {
        "username": username,
        "profile_url": f"https://github.com/{username}",
        **fields,
    }

    account = await get_account(client, user_id)

    if account:
        rows = await db(
            client,
            "PATCH",
            "github_accounts",
            {"id": f"eq.{account['id']}"},
            row,
        )
    else:
        rows = await db(
            client,
            "POST",
            "github_accounts",
            body={"user_id": user_id, **row},
        )

    return rows[0]


async def save(client, account, repos, infos, questions, model):
    await db(
        client,
        "PATCH",
        "github_repos",
        {"github_account_id": f"eq.{account['id']}"},
        {"is_selected": False},
    )

    names = [repo["name"] for repo in repos]

    for question in questions:
        if question.get("repo") not in names:
            question["repo"] = names[0]

    for repo, info in zip(repos, infos):
        row = {
            "github_account_id": account["id"],
            "github_repo_id": repo["id"],
            "name": repo["name"],
            "url": repo["html_url"],
            "description": repo["description"],
            "language": repo["language"],
            "stars": repo["stargazers_count"],
            "pushed_at": repo["pushed_at"],
            "is_selected": True,
        }

        match = {
            "github_account_id": f"eq.{account['id']}",
            "github_repo_id": f"eq.{repo['id']}",
        }

        saved = (
            await db(client, "PATCH", "github_repos", match, row)
            or await db(client, "POST", "github_repos", body=row)
        )

        info_text = json.dumps(info)

        digest = (
            await db(
                client,
                "POST",
                "repo_digests",
                body={
                    "repo_id": saved[0]["id"],
                    "repo_pushed_at": repo["pushed_at"],
                    "status": "processing",
                    "files_analyzed": info["files_read"],
                    "files_skipped": max(
                        len(info["files"]) - info["files_read"], 0
                    ),
                    "char_count": len(info_text),
                    "digest_text": info_text,
                    "model": model,
                },
            )
        )[0]

        mine = [
            question
            for question in questions
            if question["repo"] == repo["name"]
        ]

        if mine:
            rows = await db(
                client,
                "POST",
                "project_questions",
                body=[
                    {
                        "digest_id": digest["id"],
                        "question": question["question_en"],
                        "type": DB_TYPE.get(
                            question.get("topic"), "design"
                        ),
                        "key_points": {
                            key: question.get(key)
                            for key in (
                                "topic",
                                "question_bn",
                                "model_en",
                                "model_bn",
                                "keys_en",
                                "keys_bn",
                            )
                        },
                    }
                    for question in mine
                ],
            )

            for question, saved_question in zip(mine, rows):
                question["db_id"] = saved_question["id"]

        await db(
            client,
            "PATCH",
            "repo_digests",
            {"id": f"eq.{digest['id']}"},
            {"status": "ready"},
        )


# ---------- GitHub


def username_from(profile):
    match = re.match(
        r"^(?:(?:https?://)?(?:www\.)?github\.com/)?@?"
        r"([A-Za-z0-9-]{1,39})/?(?:\?.*)?$",
        profile.strip(),
    )

    if not match:
        raise HTTPException(
            400,
            "Give a GitHub username or a link like https://github.com/username",
        )

    return match.group(1).lower()


async def github_json(client, url, params):
    headers = {
        "Accept": "application/vnd.github+json",
        "User-Agent": "PrepNest",
    }

    if GITHUB_TOKEN:
        headers["Authorization"] = f"Bearer {GITHUB_TOKEN}"

    response = await client.get(url, params=params, headers=headers)

    if response.status_code == 404:
        raise HTTPException(404, "GitHub user or repository not found.")

    if response.status_code in (403, 429):
        raise HTTPException(
            502,
            "GitHub is rate-limiting us. Try again later.",
        )

    if response.status_code != 200:
        raise HTTPException(502, f"GitHub error {response.status_code}.")

    return response.json()


PINNED_QUERY = """
query($login: String!) {
  user(login: $login) {
    pinnedItems(first: 6, types: REPOSITORY) {
      nodes {
        ... on Repository {
          databaseId name nameWithOwner url description isPrivate
          stargazerCount pushedAt diskUsage
          primaryLanguage { name }
          defaultBranchRef { name }
        }
      }
    }
  }
}
"""


async def pinned_repos(client, user):
    """Public pinned repos, in profile order. Needs GITHUB_TOKEN. Any failure returns []."""
    if not GITHUB_TOKEN:
        print("No GITHUB_TOKEN: pinned repos are skipped.")
        return []

    try:
        response = await client.post(
            "https://api.github.com/graphql",
            json={"query": PINNED_QUERY, "variables": {"login": user}},
            headers={
                "Authorization": f"Bearer {GITHUB_TOKEN}",
                "User-Agent": "PrepNest",
            },
        )
        response.raise_for_status()
        nodes = response.json()["data"]["user"]["pinnedItems"]["nodes"]

    except (httpx.HTTPError, KeyError, TypeError, ValueError) as error:
        print("Could not load pinned repos:", error)
        return []

    # Same keys as the REST API, which the rest of this file uses.
    return [
        {
            "id": node["databaseId"],
            "name": node["name"],
            "full_name": node["nameWithOwner"],
            "html_url": node["url"],
            "description": node["description"],
            "language": (node["primaryLanguage"] or {}).get("name"),
            "stargazers_count": node["stargazerCount"],
            "pushed_at": node["pushedAt"],
            "default_branch": node["defaultBranchRef"]["name"],
        }
        for node in nodes
        if node
        and not node["isPrivate"]
        and node["defaultBranchRef"]
        and node["diskUsage"]
    ]


async def list_repos(client, user):
    """Up to MAX_REPOS repos: pinned ones first, then the most recently pushed."""
    picked = (await pinned_repos(client, user))[:MAX_REPOS]

    if len(picked) < MAX_REPOS:
        recent = await github_json(
            client,
            f"https://api.github.com/users/{user}/repos",
            {"per_page": 100, "sort": "pushed"},
        )
        taken = {repo["id"] for repo in picked}
        picked += [
            repo
            for repo in recent
            if repo["id"] not in taken
            and not repo["fork"]
            and not repo["archived"]
            and repo["size"] > 0
        ][: MAX_REPOS - len(picked)]

    if not picked:
        raise HTTPException(
            404,
            "No usable public repositories on this profile.",
        )

    return picked


def pick_files(tree):
    files = [
        file
        for file in tree
        if file["type"] == "blob" and not SKIP.search(file["path"])
    ]

    docs = [
        file
        for file in files
        if file["path"].lower() == "readme.md"
        or file["path"].split("/")[-1].lower() in MANIFESTS
    ]

    key_files = [
        file
        for file in files
        if KEY_FILES.search(file["path"]) and file.get("size", 0) < 40000
    ]

    source = [
        file
        for file in files
        if os.path.splitext(file["path"])[1].lower() in SOURCE_EXT
        and 300 < file.get("size", 0) < 40000
    ]

    source.sort(key=lambda file: file["size"], reverse=True)

    picked = docs[:4] + key_files[:4] + source[:MAX_SOURCE_FILES]

    return list({file["path"]: file for file in picked}.values())


def extract_keywords(path, text):
    name = path.split("/")[-1].lower()
    found = []

    if name == "readme.md":
        text = re.sub(r"```.*?```", "", text, flags=re.S)
        found = re.findall(r"^#{1,3}\s+(.+)$", text, re.M)[:10]

    elif name == "package.json":
        try:
            data = json.loads(text)
            found = (
                list(data.get("dependencies", {}))
                + list(data.get("devDependencies", {}))
            )
        except (ValueError, AttributeError, TypeError):
            pass

    elif name == "requirements.txt":
        found = [
            re.split(r"[=<>\[~!; ]", line)[0]
            for line in text.splitlines()
            if line.strip() and not line.startswith(("#", "-"))
        ]

    elif name in MANIFESTS:
        found = [
            a or b
            for a, b in re.findall(
                r"<artifactId>([^<]+)<|^\s{2}([a-z_0-9]+):",
                text,
                re.M,
            )
        ]

    else:
        found += re.findall(
            r"\b(?:class|interface|def|function|fun|func)\s+"
            r"([A-Za-z_]\w{2,})",
            text,
        )
        found += re.findall(
            r"^\s*(?:import|from)\s+['\"]?([A-Za-z_@][\w@/.\-]*)",
            text,
            re.M,
        )
        found += re.findall(
            r"\bfrom\s+['\"]([^.'\"][^'\"]*)['\"]",
            text,
        )

    return list(
        dict.fromkeys(
            keyword.strip()
            for keyword in found
            if keyword.strip()
            and keyword != "type"
            and not keyword.startswith("@/")
        )
    )[:20]


async def read_repo(client, repo):
    full = repo["full_name"]
    branch = repo["default_branch"]

    info = {
        "files_read": 0,
        "repo": repo["name"],
        "description": repo["description"] or "",
        "language": repo["language"],
        "files": [],
        "readme": "",
        "keywords": {},
        "snippets": {},
    }

    try:
        tree = (
            await github_json(
                client,
                f"https://api.github.com/repos/{full}/git/trees/{quote(branch)}",
                {"recursive": "1"},
            )
        )["tree"]

        files = pick_files(tree)

        responses = await asyncio.gather(
            *[
                client.get(
                    f"https://raw.githubusercontent.com/{full}/"
                    f"{quote(branch)}/{quote(file['path'])}"
                )
                for file in files
            ],
            return_exceptions=True,
        )

    except (HTTPException, httpx.HTTPError) as error:
        print(f"Could not read {full}:", error)
        return info

    info["files"] = [
        file["path"]
        for file in tree
        if file["type"] == "blob" and not SKIP.search(file["path"])
    ][:80]

    for file, response in zip(files, responses):
        if isinstance(response, Exception) or response.status_code != 200:
            continue

        info["files_read"] += 1

        if file["path"].lower() == "readme.md":
            info["readme"] = response.text[:2500]

        elif KEY_FILES.search(file["path"]):
            info["snippets"][file["path"]] = response.text[:800]

        words = extract_keywords(file["path"], response.text)

        if words:
            info["keywords"][file["path"]] = words

    return info


# ---------- Facts from a saved digest (no LLM)


def package_of(token):
    """'react-dom/client' -> 'react-dom', '@supabase/supabase-js/x' -> '@supabase/supabase-js'."""
    parts = str(token).lower().split("/")
    return "/".join(parts[:2]) if parts[0].startswith("@") else parts[0]


def split_words(name):
    """'PaymentPage' / 'payment_page' / 'payment-page' -> 'payment'."""
    name = re.sub(
        r"(?<=[a-z0-9])(Page|Screen|View|Controller|Routes?|Router|"
        r"Component|Container)$",
        "",
        name,
    )
    name = re.sub(r"[_\-](page|screen|view|controller|routes?|router)$", "", name, flags=re.I)
    name = re.sub(r"(?<=[a-z0-9])(?=[A-Z])", " ", name)
    return re.sub(r"[_\-\s]+", " ", name).strip().lower()


def clean_feature(raw):
    word = split_words(str(raw))

    if (
        len(word) < 3
        or word.isdigit()
        or len(word.split()) > 3
        or word in NOISE
    ):
        return None

    return word


def table_name(raw):
    name = re.sub(r"(?<=[a-z0-9])(?=[A-Z])", "_", str(raw)).lower()
    return None if name in NOT_TABLES or len(name) < 3 else name


def readme_features(text):
    """Bullets under a 'Features' heading, then the other README headings."""
    found = []

    section = re.search(
        r"^#{1,4}[^\n]*features?[^\n]*\n(.*?)(?=^#{1,4}\s|\Z)",
        text,
        re.I | re.M | re.S,
    )

    if section:
        for line in re.findall(r"^\s*[-*]\s+(.+)$", section.group(1), re.M):
            line = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", line)
            line = re.sub(r"[*_`]", "", line)
            line = re.split(r"\s[-–—:]\s|:", line)[0]
            line = re.sub(r"^[^\w]+", "", line).strip(" .")

            if 3 <= len(line) <= 40 and len(line.split()) <= 5:
                found.append(line)

    for heading in re.findall(r"^#{1,3}\s+(.+)$", text, re.M):
        heading = re.sub(r"^[^\w]+", "", heading).strip()

        if (
            3 <= len(heading) <= 40
            and len(heading.split()) <= 4
            and not HEADING_NOISE.search(heading)
        ):
            found.append(heading)

    return found


def extract_facts(info):
    """Pull project facts out of one saved digest. Plain code, no LLM."""
    files = info.get("files") or []
    readme = info.get("readme") or ""
    snippets = info.get("snippets") or {}
    keywords = info.get("keywords") or {}

    flat_keywords = [word for words in keywords.values() for word in words]
    packages = {package_of(word) for word in flat_keywords}
    blob = "\n".join(
        [
            info.get("description") or "",
            readme,
            *snippets.values(),
            *files,
            *flat_keywords,
        ]
    ).lower()
    names = {path.split("/")[-1].lower() for path in files}

    def found(group):
        return list(
            dict.fromkeys(label for key, label in group.items() if key in packages)
        )

    frontend, backend, databases = found(FRONTEND), found(BACKEND), found(DATABASES)
    stack = frontend[:1] + backend[:1] + databases[:1]

    # Tables and entities: SQL / ORM definitions, then model file names.
    tables = {}

    for text in snippets.values():
        for pattern in TABLE_PATTERNS:
            for raw in re.findall(pattern, text, re.I | re.M):
                name = table_name(raw)
                if name:
                    tables.setdefault(name.rstrip("s"), name)

    for path in files:
        match = ENTITY_FILE.search(path)
        name = table_name(match.group(1)) if match else None
        if name:
            tables.setdefault(name.rstrip("s"), name)

    # Features: README bullets and headings first, then pages, routes and files.
    candidates = list(readme_features(readme))

    for path in files:
        match = FEATURE_DIR.search(path)
        if match:
            candidates.append(match.group(1))

    for text in snippets.values():
        for route in ROUTE.findall(text):
            for part in route.split("/"):
                if part and not part.startswith((":", "{", "<")):
                    candidates.append(part)
                    break

    features = {}

    for raw in candidates:
        raw = str(raw).strip()
        word = raw if " " in raw and raw[:1].isupper() else clean_feature(raw)

        if word and word.lower() not in NOISE:
            features.setdefault(word.lower(), word)

    # Roles and auth.
    roles = [
        role for role in ROLE_WORDS if re.search(rf"\b{role}\b", blob)
    ][:4]
    has_auth = bool(
        re.search(r"\b(auth|login|jwt|signin|sign-in|signup|sign-up|oauth)\b", blob)
    )

    # Deployment.
    host = next((label for name, label in HOST_FILES if name in names), "")

    if not host:
        match = re.search(
            r"\b(vercel|netlify|heroku|railway|aws|azure|cloudflare)\b|render\.com",
            readme.lower(),
        )
        host = HOST_WORDS.get(match.group(0), "") if match else ""

    has_deploy = bool(
        host
        or any(n.startswith(("dockerfile", "docker-compose")) for n in names)
        or any(path.startswith(".github/workflows/") for path in files)
    )

    # Usability signals.
    usability = []

    if re.search(r"responsive|mobile[- ]friendly|@media", blob):
        usability.append("responsive design")

    if re.search(r"dark[- ]?(mode|theme)", blob):
        usability.append("dark mode")

    if packages & {"i18next", "react-i18next", "vue-i18n", "next-intl", "react-intl"} or re.search(
        r"(^|/)(locales?|i18n|translations?)(/|\.)|multilingual|bilingual|localization",
        blob,
        re.M,
    ):
        usability.append("multi-language support")

    if re.search(r"accessib|a11y|aria-", blob):
        usability.append("accessibility")

    if re.search(r"\bpwa\b|service-worker|manifest\.json|workbox", blob):
        usability.append("PWA support")

    return {
        "project": info.get("repo") or "this project",
        "stack": stack,
        "databases": databases,
        "tables": list(tables.values())[:6],
        "features": list(features.values())[:8],
        "roles": roles,
        "has_auth": has_auth,
        "host": host,
        "has_deploy": has_deploy,
        "usability": usability,
    }


# ---------- Question templates (English and Bangla, written by hand)


def join_words(items, joiner="and"):
    items = list(items)

    if len(items) < 2:
        return "".join(items)

    return ", ".join(items[:-1]) + f" {joiner} " + items[-1]


def feature_matches_table(feature, table):
    return any(
        len(word.rstrip("s")) >= 3 and word.rstrip("s") in table
        for word in feature.lower().split()
    )


def build_question(topic, f):
    """Fill one template. Returns (english, bangla), or None when the repo has no facts for it."""
    p = '"' + f["project"] + '"'
    tables, features = f["tables"], f["features"]
    feature = random.choice(features) if features else ""
    result = None

    if topic == "purpose":
        result = (
            f"what real-world problem does the project {p} solve?",
            f"{p} প্রজেক্টটি বাস্তব জীবনের কোন সমস্যার সমাধান করে?",
        )

    elif topic == "difference":
        result = (
            f"how does the project {p} differ from existing solutions?",
            f"{p} প্রজেক্টটি বিদ্যমান সমাধানগুলো থেকে কীভাবে আলাদা?",
        )

    elif topic == "database":
        if len(tables) >= 2:
            a, b = random.sample(tables, 2)
            result = (
                f"explain the database structure of the project {p}. "
                f"How are {a} and {b} related?",
                f"{p} প্রজেক্টের ডেটাবেস স্ট্রাকচার ব্যাখ্যা করুন। "
                f"{a} ও {b} এর মধ্যে সম্পর্ক কী?",
            )
        elif tables:
            result = (
                f"explain the database structure of the project {p}. "
                f"What does the {tables[0]} table store?",
                f"{p} প্রজেক্টের ডেটাবেস স্ট্রাকচার ব্যাখ্যা করুন। "
                f"{tables[0]} টেবিলে কী সংরক্ষণ করা হয়?",
            )
        elif f["databases"]:
            engine = f["databases"][0]
            result = (
                f"how did you store data in the project {p} using {engine}, "
                f"and what would its ERD look like?",
                f"{p} প্রজেক্টে {engine} ব্যবহার করে ডেটা কীভাবে সংরক্ষণ করেছেন "
                f"এবং এর ERD কেমন হবে?",
            )

    elif topic == "usability" and f["usability"]:
        signal = random.choice(f["usability"])
        result = (
            f"how did you make the project {p} user friendly? "
            f"Tell me about {signal}.",
            f"{p} প্রজেক্টটি ব্যবহারকারীর জন্য সহজ করতে আপনি কী করেছেন? "
            f"{signal} সম্পর্কে বলুন।",
        )

    elif topic == "features" and feature:
        result = (
            f"why did you add the {feature} feature to the project {p}, "
            f"and why was it necessary?",
            f"{p} প্রজেক্টে কেন {feature} ফিচারটি যোগ করেছেন এবং এটি কেন প্রয়োজনীয় ছিল?",
        )

    elif topic == "deployment" and f["has_deploy"]:
        if f["host"]:
            result = (
                f"what problems did you face deploying the project {p} "
                f"on {f['host']}?",
                f"{p} প্রজেক্ট {f['host']}-এ ডিপ্লয় করতে গিয়ে কী কী সমস্যার মুখে পড়েছেন?",
            )
        else:
            result = (
                f"what problems did you face deploying the project {p} "
                f"in production?",
                f"{p} প্রজেক্ট প্রোডাকশনে ডিপ্লয় করতে গিয়ে কী কী সমস্যার মুখে পড়েছেন?",
            )

    elif topic == "architecture":
        if f["stack"]:
            result = (
                f"explain the system architecture of the project {p}. "
                f"Why did you use {join_words(f['stack'])}?",
                f"{p} প্রজেক্টের সিস্টেম আর্কিটেকচার ব্যাখ্যা করুন। "
                f"{join_words(f['stack'], 'ও')} কেন ব্যবহার করেছেন?",
            )
        else:
            result = (
                f"explain the system architecture of the project {p}.",
                f"{p} প্রজেক্টের সিস্টেম আর্কিটেকচার ব্যাখ্যা করুন।",
            )

    elif topic == "stakeholders":
        if f["roles"]:
            result = (
                f"who are the stakeholders of the project {p}, such as "
                f"{join_words(f['roles'])}, and what are their use cases?",
                f"{p} প্রজেক্টের স্টেকহোল্ডার কারা, যেমন {join_words(f['roles'], 'ও')}, "
                f"এবং তাদের ইউজ কেস কী কী?",
            )
        else:
            result = (
                f"who are the stakeholders of the project {p}, "
                f"and what are their use cases?",
                f"{p} প্রজেক্টের স্টেকহোল্ডার কারা এবং তাদের ইউজ কেস কী কী?",
            )

    elif topic == "roles" and (f["roles"] or f["has_auth"]):
        result = (
            f"does the project {p} have user roles? "
            f"How did you verify auth for them?",
            f"{p} প্রজেক্টে কি ইউজার রোল আছে? তাদের জন্য অথেন্টিকেশন কীভাবে যাচাই করেছেন?",
        )

    elif topic == "feature_how" and feature:
        result = (
            f"how did you implement the {feature} feature in the project {p}?",
            f"{p} প্রজেক্টে {feature} ফিচারটি কীভাবে ইমপ্লিমেন্ট করেছেন?",
        )

    elif topic == "feature_why" and feature:
        result = (
            f"why is the {feature} feature necessary in the project {p}?",
            f"{p} প্রজেক্টে {feature} ফিচারটি কেন প্রয়োজনীয়?",
        )

    elif topic == "feature_db" and features and tables:
        match = [
            item
            for item in features
            if any(feature_matches_table(item, table) for table in tables)
        ]
        feature = random.choice(match or features)
        result = (
            f"which database tables did you use for the {feature} feature "
            f"in the project {p}?",
            f"{p} প্রজেক্টে {feature} ফিচারের জন্য কোন কোন ডেটাবেস টেবিল ব্যবহার করেছেন?",
        )

    if not result:
        return None

    return PREFIX_EN + result[0], PREFIX_BN + result[1]


def to_bank_shape(question):
    """Return the object InterviewRoom.jsx expects."""

    def words(value):
        return (
            [str(item).lower() for item in value[:8]]
            if isinstance(value, list)
            else []
        )

    en = str(question["question_en"]).strip()
    bn = str(question.get("question_bn") or en).strip()
    repo = str(question.get("repo") or "")

    return {
        "id": f"gh_{question.get('db_id') or time.time_ns()}",
        "kind": "github",
        "en": en,
        "bn": bn,
        "model": {
            "en": str(question.get("model_en") or ""),
            "bn": str(question.get("model_bn") or ""),
        },
        "keys": {
            "en": words(question.get("keys_en")),
            "bn": words(question.get("keys_bn")),
        },
        "github": {
            "repo": repo,
            "project_question_id": question.get("db_id"),
        },
    }


def fallback_question(repo):
    """Used only if building a question from the digest crashes."""
    return {
        "repo": repo,
        "topic": "purpose",
        "question_en": f'{PREFIX_EN}what real-world problem does the project "{repo}" solve?',
        "question_bn": f'{PREFIX_BN}"{repo}" প্রজেক্টটি বাস্তব জীবনের কোন সমস্যার সমাধান করে?',
    }


# ---------- Sync and question generation


async def sync_repos(client, user_id, username):
    """Read the repos from GitHub and save their digests. Skips if synced recently."""
    account = await get_account(client, user_id)

    if (
        account
        and account["username"] == username
        and account.get("sync_status") == "ok"
        and account.get("last_synced_at")
        and datetime.now(timezone.utc)
        - datetime.fromisoformat(account["last_synced_at"].replace("Z", "+00:00"))
        < timedelta(hours=CHECK_HOURS)
    ):
        saved = await load_saved_digests(client, account)
        if saved:
            return len(saved)

    account = await set_account(
        client, user_id, username, sync_status="syncing", sync_error=None
    )

    try:
        repos = await list_repos(client, username)
        infos = await asyncio.gather(*[read_repo(client, repo) for repo in repos])

        # Do not save a repo we could not read.
        readable = [(r, i) for r, i in zip(repos, infos) if i["files_read"]]
        if not readable:
            raise HTTPException(502, "Could not read any repository files.")

        repos, infos = zip(*readable)
        await save(client, account, repos, infos, [], "")

    except Exception as error:
        await set_account(
            client,
            user_id,
            username,
            sync_status="failed",
            sync_error=str(error)[:500],
        )
        raise

    await set_account(
        client,
        user_id,
        username,
        sync_status="ok",
        sync_error=None,
        last_synced_at=now(),
    )

    return len(repos)


def pick_other(options, last):
    """Random choice that is not the previous one, when there is another."""
    return random.choice([o for o in options if o != last] or options)


async def questions_from_digests(client, user_id, role):
    account = await get_account(client, user_id)
    saved = await load_saved_digests(client, account) if account else []

    if not saved:
        return []

    # One repo and one topic per interview. Only topics this repo has facts for are used.
    name = pick_other([info["repo"] for info in saved], last_repo.get(user_id))
    repo = next(info for info in saved if info["repo"] == name)

    try:
        facts = extract_facts(repo)
        built = {topic: build_question(topic, facts) for topic in TOPICS}
        topic = pick_other(
            [t for t in TOPICS if built[t]], last_topic.get(user_id)
        )
        english, bangla = built[topic]

    except Exception as error:  # a strange digest must never break the interview
        print("Could not build a question:", error)
        return [fallback_question(name)]

    last_repo[user_id], last_topic[user_id] = name, topic

    return [
        {
            "repo": name,
            "topic": topic,
            "question_en": english,
            "question_bn": bangla,
        }
    ]


def bearer_token(authorization):
    if not has_db():
        raise HTTPException(
            503, "Server is missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY."
        )

    token = authorization.removeprefix("Bearer ").strip()

    if not token:
        raise HTTPException(401, "Sign in first.")

    return token


# ---------- Routes


@router.get("/github/health", summary="GitHub question service health")
async def github_health():
    """Is the GitHub question service up, and is the database configured?"""
    return {"ok": True, "database": has_db()}


@router.post("/github/sync", summary="Sync the signed-in user's GitHub repos")
async def github_sync(
    body: GithubSyncBody,
    authorization: str = Header(""),
):
    """Read the user's public repositories and store a digest of each.

    Needs `Authorization: Bearer <Supabase access token>`. Returns how many repos were saved.
    """
    token = bearer_token(authorization)
    username = username_from(body.profile)

    try:
        async with httpx.AsyncClient(timeout=20) as client:
            user_id = await db_user_id(client, token)
            count = await sync_repos(client, user_id, username)

    except httpx.HTTPError as error:
        print("Request failed:", error)
        raise HTTPException(502, "Could not reach the database or GitHub.")

    return {"status": "ok", "repos": count}


@router.post("/interview-questions", summary="Interview questions from the user's GitHub projects")
async def interview_questions(
    body: InterviewBody,
    authorization: str = Header(""),
):
    """Pick `count` questions about the user's own repositories for the given role.

    Needs `Authorization: Bearer <Supabase access token>`. Questions come back in the question bank's shape.
    """
    token = bearer_token(authorization)

    try:
        async with httpx.AsyncClient(timeout=20) as client:
            user_id = await db_user_id(client, token)
            questions = await questions_from_digests(
                client, user_id, body.role.strip()[:80]
            )

    except httpx.HTTPError as error:
        print("Request failed:", error)
        raise HTTPException(502, "Could not reach the database.")

    picked = random.sample(questions, min(body.count, len(questions)))

    return {"questions": [to_bank_shape(question) for question in picked]}