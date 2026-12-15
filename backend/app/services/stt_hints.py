"""Help speech-to-text get tech words right: a per-question hint before transcription, a term fix-up after.

1. hint_prompt(question, language) -> a short text the speech service passes to Whisper as initial_prompt.
   Whisper treats it as "what was said just before", so it spells the listed words the way they are written
   there ("Kubernetes", not "cuber netties"), and for Bangla it nudges the model to keep tech words in English
   letters. The words come from the question's row in interview_answer_keywords.csv (core keywords first), so
   every bank question gets its own hint with no hand-written text:
       en: "Topics: JWT, token, header, signature, expiry."
       bn: "আমি JWT, token, header, signature, expiry নিয়ে কথা বলছি।"
   None when the question has no keywords (CV, GitHub and local questions): the service then uses its own default.

2. fix_terms(text, language, question) -> the transcript with tech words written the standard way.
   Bangla: a Bangla-script spelling from bn_term_aliases.csv is replaced by the English term
   ("জাভাস্ক্রিপ্টে" -> "JavaScript এ", "ডাটাবেস" -> "database"), and a Bangla-script word that sounds like one
   of the question's keywords becomes that keyword ("হেডার" -> "header"). English: a few known mishearings
   ("my sequel" -> "MySQL"). Mishearings that are also ordinary words ("jason") are fixed only when the
   question is about that term. Keyword scoring already matches the Bangla spellings on its own; this makes the
   transcript the candidate reads, and the grammar check, use the same words the scorer looks for.

Pure Python and the csv files the scorer already loads, so nothing new is installed on Render.
"""
from __future__ import annotations

import re
import unicodedata
from functools import lru_cache
from typing import Optional

from ..logging_setup import get_logger
from ..schemas import Question
from . import keywords_bn as kb

log = get_logger("stt_hints")

MAX_TERMS = 12
MAX_TERM_CHARS = 150   # the term list; the whole prompt stays far under Whisper's 223-token prompt limit
MAX_TERM_WORDS = 3     # longer keyword phrases ("prints false then true") are not words Whisper mishears

EN_TEMPLATE = "Topics: {terms}."
BN_TEMPLATE = "আমি {terms} নিয়ে কথা বলছি।"

# How the terms are written in the prompt and in fixed transcripts. Whisper copies the prompt's spelling,
# so "PostgreSQL" in the prompt gives "PostgreSQL" in the transcript. Anything not listed: the spelling used in
# the question text if it is there, otherwise the csv's lowercase form.
DISPLAY = {
    "react": "React", "reactjs": "React.js", "react js": "React.js", "python": "Python", "java": "Java",
    "javascript": "JavaScript", "typescript": "TypeScript", "node": "Node", "nodejs": "Node.js",
    "node js": "Node.js", "fastapi": "FastAPI", "supabase": "Supabase", "postgresql": "PostgreSQL",
    "postgres": "Postgres", "mysql": "MySQL", "mongodb": "MongoDB", "nosql": "NoSQL", "redis": "Redis",
    "docker": "Docker", "kubernetes": "Kubernetes", "git": "Git", "github": "GitHub", "gitlab": "GitLab",
    "leetcode": "LeetCode", "django": "Django", "flask": "Flask", "linux": "Linux", "graphql": "GraphQL",
    "oauth": "OAuth", "nginx": "Nginx", "kafka": "Kafka", "spring": "Spring", "angular": "Angular",
    "vue": "Vue", "nextjs": "Next.js", "next js": "Next.js", "express": "Express", "pandas": "pandas",
    "numpy": "NumPy", "pytorch": "PyTorch", "tensorflow": "TensorFlow", "scikit learn": "scikit-learn",
    "excel": "Excel", "tableau": "Tableau", "power bi": "Power BI", "jira": "Jira", "scrum": "Scrum",
    "agile": "Agile", "postman": "Postman", "selenium": "Selenium", "jenkins": "Jenkins", "azure": "Azure",
    "devops": "DevOps", "ci cd": "CI/CD", "c++": "C++", "cpp": "C++", "c#": "C#", "golang": "Go",
    "windows": "Windows", "active directory": "Active Directory", "big o": "Big O", "o n": "O(n)",
    "base62": "base62", "rest api": "REST API", "restful": "RESTful", "websocket": "WebSocket",
    "usestate": "useState", "useeffect": "useEffect", "usememo": "useMemo", "usecallback": "useCallback",
    "usecontext": "useContext", "useref": "useRef", "usereducer": "useReducer", "kubectl": "kubectl",
    "replicaset": "ReplicaSet", "nodeport": "NodePort", "configmap": "ConfigMap", "oomkilled": "OOMKilled",
    "crashloopbackoff": "CrashLoopBackOff", "hs256": "HS256", "rs256": "RS256", "base64": "base64",
    "localstorage": "localStorage", "sessionstorage": "sessionStorage", "httponly": "HttpOnly",
    "samesite": "SameSite", "dockerfile": "Dockerfile", "postgre": "Postgres", "elasticsearch": "Elasticsearch",
}
ACRONYMS = {
    "api", "sql", "oop", "http", "https", "html", "css", "json", "jwt", "url", "cpu", "gpu", "ram", "dbms",
    "rdbms", "aws", "gcp", "os", "ui", "ux", "id", "rest", "tcp", "udp", "dns", "ip", "ssl", "tls", "xss", "csrf",
    "cors", "orm", "mvc", "crud", "acid", "cap", "sdk", "ide", "cli", "vpn", "lan", "wan", "dhcp", "vlan", "ssh",
    "ftp", "smtp", "cdn", "dom", "spa", "ssr", "csp", "rbac", "mfa", "sso", "ldap", "nat", "osi", "kpi", "sla",
    "etl", "eda", "nlp", "llm", "rag", "cnn", "rnn", "lstm", "svm", "knn", "pca", "roc", "auc", "mae", "mse",
    "rmse", "bfs", "dfs", "lru", "dag", "tdd", "bdd", "qa", "mvp", "prd", "okr", "raid", "nas", "san", "iam",
    "vm", "ci", "cd", "ipc", "jvm", "gc", "io", "rpc", "grpc", "soap", "xml", "yaml", "s3", "ec2", "k8s", "ttl",
}

# English mishearings: canonical term -> what Whisper writes instead. Matched as whole words, any case.
EN_FIXES_ALWAYS = {
    "MySQL": ["my sequel", "my s q l"],
    "PostgreSQL": ["postgres sequel", "postgre sequel", "post gress sequel", "post gres q l", "postgre sql"],
    "NoSQL": ["no sequel"],
    "Kubernetes": ["cuber netties", "cuber nettis", "kuber netties", "kubernetis", "kubernates", "cubernetes"],
    "GraphQL": ["graph q l", "graph ql"],
    "Node.js": ["node js", "node j s", "nodejs"],
    "React.js": ["react js", "react j s"],
    "Next.js": ["next js", "next j s"],
    "FastAPI": ["fast api", "fast a p i"],
    "LeetCode": ["leet code", "lead code"],
    "Supabase": ["supa base", "super base", "soupabase"],
    "OAuth": ["o auth", "oh auth"],
    "JWT": ["j w t", "jay double you tee"],
    "CI/CD": ["ci cd", "c i c d", "ci slash cd"],
    "DevOps": ["dev ops"],
    "GitHub": ["git hub"],
    "kubectl": ["kuberctl", "kube ctl", "cube ctl", "kube control", "cube control", "kubecontrol"],
    "OOMKilled": ["oom killed", "o o m killed"],
    "CrashLoopBackOff": ["crash loop back off", "crash loop backoff"],
}
# Also ordinary words or names: fixed only when the question's keywords contain the term.
EN_FIXES_IF_ASKED = {
    "JSON": ["jason", "jayson"],
    "SQL": ["sequel"],
    "Redis": ["reddis", "radish"],
    "Nginx": ["engine x", "engine ex"],
    "Django": ["jango"],
    "Kafka": ["kafca"],
    "API": ["a p i"],
    "cache": ["cash"],
    "queue": ["cue"],
    "Linux": ["linnux"],
    "useState": ["use state"],
    "useEffect": ["use effect"],
    "useMemo": ["use memo"],
    "useCallback": ["use callback"],
    "useRef": ["use ref"],
}

_BN = "ঀ-৿"
# A Bangla ending glued to a term after the replacement is written as a separate word, and a vowel sign that
# cannot stand alone becomes its full vowel: "ডাটাবেসে" -> "database এ", "রিয়েক্টের" -> "React এর".
_FREE_VOWEL = {"ে": "এ", "ি": "ই", "া": "আ", "ো": "ও", "ু": "উ"}


def _ascii(s: str) -> bool:
    return all(ord(c) < 128 for c in s)


def display(term: str, question_text: str = "") -> str:
    t = term.strip()
    low = t.lower()
    if low in DISPLAY:
        return DISPLAY[low]
    if question_text:
        m = re.search(rf"(?<![\w]){re.escape(t)}(?![\w])", question_text, re.I)
        if m and m.group(0) != m.group(0).lower():
            return m.group(0)
    if " " not in low and low in ACRONYMS:
        return low.upper()
    if " " in low:  # "rest api" -> "REST API"
        return " ".join(display(p) for p in low.split())
    return t


# ---------------------------------------------------------------------------
# 1. The hint prompt
# ---------------------------------------------------------------------------
@lru_cache(maxsize=1)
def _keyword_rows() -> dict:
    try:
        from ..data import score_answer as sa

        return sa.load_keywords()
    except Exception as e:  # noqa: BLE001  (a missing csv only means no hint)
        log.warning("question keywords unavailable, no speech hints: %s", e)
        return {}


def _bank_id(question: Optional[Question]) -> Optional[int]:
    from .scoring import _bank_id as bank_id  # one definition of "bank_68" -> 68

    return bank_id(question) if question is not None else None


def _named_in(question_text: str) -> list[str]:
    """Product and acronym names written in the question text: "Kubernetes", "JWT", "useState"."""
    out = []
    for i, w in enumerate(re.findall(r"[A-Za-z][A-Za-z0-9.+#]*[A-Za-z0-9+#]|[A-Z]", question_text)):
        low = w.lower()
        known = low in DISPLAY or low in ACRONYMS
        styled = any(c.isupper() for c in w[1:]) or (w[0].isupper() and i > 0 and low not in _COMMON_CAPS)
        if (known or styled) and len(w) > 1:
            out.append(w)
    return out


_COMMON_CAPS = {"i", "what", "how", "why", "when", "which", "who", "explain", "describe", "compare", "give", "tell",
                "is", "are", "do", "does", "can", "should", "would", "the", "a", "an", "in", "and", "or", "if"}


def _usable(term: str) -> bool:
    words = term.split()
    return (_ascii(term) and 0 < len(words) <= MAX_TERM_WORDS and not term.replace(" ", "").isdigit()
            and not re.match(r"^o (n|of|log)\b", term))  # complexity phrases: "o n to the 2"


def question_terms(question: Optional[Question]) -> list[str]:
    """The question's keyword terms, display-cased, core keywords first, deduplicated and within the size limits."""
    qid = _bank_id(question)
    row = _keyword_rows().get(qid) if qid is not None else None
    if not row:
        return []
    qtext = row.get("question_text") or (question.text if question else "")
    # tech names in the question itself ("... in Kubernetes?"), then the first variant of each core keyword group,
    # then the other core variants, then the support groups
    candidates = _named_in(qtext) + [g[0] for g in row["_core"]] + [v for g in row["_core"] for v in g[1:]] \
        + [g[0] for g in row["_support"]]
    out, seen, size = [], set(), 0
    for c in candidates:
        if not _usable(c):
            continue
        d = display(c, qtext)
        if d.lower() in seen:
            continue
        if len(out) >= MAX_TERMS or size + len(d) + 2 > MAX_TERM_CHARS:
            break
        out.append(d)
        seen.add(d.lower())
        size += len(d) + 2
    return out


def hint_prompt(question: Optional[Question], language: str) -> Optional[str]:
    terms = question_terms(question)
    if not terms:
        return None
    return (BN_TEMPLATE if language == "bn" else EN_TEMPLATE).format(terms=", ".join(terms))


# ---------------------------------------------------------------------------
# 2. The fix-up after transcription
# ---------------------------------------------------------------------------
def _question_words(question: Optional[Question]) -> set[str]:
    qid = _bank_id(question)
    row = _keyword_rows().get(qid) if qid is not None else None
    if not row:
        return set()
    words = {v.lower() for g in row["_core"] + row["_support"] for v in g}
    return words | {w for v in list(words) for w in v.split()}


@lru_cache(maxsize=1)
def _bn_pattern() -> tuple[Optional[re.Pattern], dict]:
    try:
        from ..data import score_answer as sa

        sa.load_aliases()  # adds bn_term_aliases.csv to keywords_bn.TERM_ALIASES (once)
    except Exception as e:  # noqa: BLE001
        log.warning("bn_term_aliases.csv unavailable, only the built-in aliases are used: %s", e)
    lookup: dict[str, str] = {}
    for term, aliases in kb.TERM_ALIASES.items():
        if term.startswith("o of") or not _ascii(term):  # Big O phrases ("ও এন") collide with the word "ও"
            continue
        for a in aliases:
            a = unicodedata.normalize("NFC", a).strip()
            if not a or any(len(p) < 2 for p in a.split()):  # a one-letter piece is too easy to hit by chance
                continue
            lookup.setdefault(a, term)
    if not lookup:
        return None, {}
    alts = "|".join(re.escape(a).replace(r"\ ", r"\s+") for a in sorted(lookup, key=len, reverse=True))
    suf = "|".join(re.escape(x) for x in kb.BN_SUFFIXES)
    pat = re.compile(rf"(?<![{_BN}\w])({alts})({suf})?(?![{_BN}\w])")
    return pat, lookup


def _bn_ending(suffix: Optional[str]) -> str:
    if not suffix:
        return ""
    return " " + (_FREE_VOWEL.get(suffix[0], suffix[0]) + suffix[1:])


FUZZY_MIN = 0.9  # a little stricter than the scorer's 0.88, because this changes what the candidate reads
_BN_WORD = re.compile(rf"[{_BN}]+")


def _fuzzy_bangla(text: str, question: Optional[Question]) -> str:
    """A Bangla-script word that sounds like one of this question's one-word keywords becomes that keyword
    ("হেডার" -> "header" on a JWT question). The same sound-alike test the scorer uses (keywords_bn), limited to
    the current question's keywords of 4 letters or more, so ordinary words are not touched."""
    kws = sorted({w for w in _question_words(question) if " " not in w and len(w) >= 4 and w.isascii() and w.isalpha()})
    if not kws:
        return text

    def swap(m: re.Match) -> str:
        word = m.group(0)
        best, score = None, FUZZY_MIN
        for kw in kws:
            s = kb._fuzzy_token(word, kw)
            if s >= score:
                best, score = kw, s
        if best is None:
            return word
        ending = next((x for x in kb.BN_SUFFIXES if word.endswith(x) and kb._fuzzy_token(word[: -len(x)], best) >= FUZZY_MIN), None)
        return display(best) + _bn_ending(ending)

    return _BN_WORD.sub(swap, text)


def fix_bangla(text: str, question: Optional[Question] = None) -> str:
    pat, lookup = _bn_pattern()
    if not text:
        return text
    text = unicodedata.normalize("NFC", text).translate(kb._ZW)

    def swap(m: re.Match) -> str:
        alias = re.sub(r"\s+", " ", m.group(1))
        return display(lookup.get(alias, alias)) + _bn_ending(m.group(2))

    if pat is not None:
        text = pat.sub(swap, text)
    return _fuzzy_bangla(text, question) if question is not None else text


@lru_cache(maxsize=64)
def _en_pattern(allowed: frozenset) -> tuple[Optional[re.Pattern], dict]:
    lookup = {}
    for canon, wrong in EN_FIXES_ALWAYS.items():
        for w in wrong:
            lookup[w] = canon
    for canon, wrong in EN_FIXES_IF_ASKED.items():
        if canon.lower() in allowed:
            for w in wrong:
                lookup[w] = canon
    if not lookup:
        return None, {}
    alts = "|".join(re.escape(w).replace(r"\ ", r"[\s-]+") for w in sorted(lookup, key=len, reverse=True))
    return re.compile(rf"(?<![\w.])({alts})(?![\w])", re.I), lookup


def fix_english(text: str, question: Optional[Question] = None) -> str:
    if not text:
        return text
    asked = frozenset(w for w in _question_words(question)
                      if w in {c.lower() for c in EN_FIXES_IF_ASKED})
    pat, lookup = _en_pattern(asked)
    if pat is None:
        return text
    return pat.sub(lambda m: lookup[re.sub(r"[\s-]+", " ", m.group(1).lower())], text)


def fix_terms(text: str, language: str, question: Optional[Question] = None) -> str:
    """Never raises: on any error the transcript is returned unchanged."""
    try:
        if language == "bn":
            text = fix_bangla(text, question)  # Bangla answers mix in English, so the English fixes apply too
        return fix_english(text, question)
    except Exception as e:  # noqa: BLE001
        log.warning("term fix-up failed, transcript kept as heard: %s", e)
        return text
