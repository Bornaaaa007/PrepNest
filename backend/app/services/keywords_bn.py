"""
Keyword matching for Bangla and mixed Bangla-English transcripts.

Bangla speech-to-text models often write English tech terms in Bangla script
("রিয়্যাক্ট" for React, "এপিআই" for API). The rubric keywords are English, so
we match each keyword in three ways, strongest first:

1. exact   - the English word itself, case-insensitive ("React", "react").
2. alias   - a known Bangla-script spelling from TERM_ALIASES ("রিয়্যাক্ট").
3. fuzzy   - a sound-alike: both sides are reduced to a consonant "skeleton"
             (romanized for Bangla), so "কুবারনেটিস" ~ "kubernetes" and "reeds" ~ "reads".

Pure Python, no extra dependencies, so it is safe for the deploy requirements.
"""
from __future__ import annotations

import re
import unicodedata
from difflib import SequenceMatcher

# ---------------------------------------------------------------------------
# 1. Known Bangla-script spellings of English tech terms.
#    Key = canonical English keyword (lowercase). Add more as you find them.
# ---------------------------------------------------------------------------
TERM_ALIASES: dict[str, list[str]] = {
    # acronyms (spelled letter by letter, so fuzzy matching cannot catch them)
    "api": ["এপিআই", "এপি আই", "এ পি আই", "এপিয়াই"],
    "sql": ["এসকিউএল", "এস কিউ এল", "সিকুয়েল", "সিকোয়েল"],
    "oop": ["ওওপি", "ও ও পি"],
    "http": ["এইচটিটিপি"],
    "html": ["এইচটিএমএল"],
    "css": ["সিএসএস"],
    "json": ["জেসন", "জেএসওএন"],
    "jwt": ["জেডব্লিউটি", "জেডাব্লিউটি"],
    "url": ["ইউআরএল"],
    "cpu": ["সিপিইউ"],
    "ram": ["র‍্যাম", "র্যাম"],
    "dbms": ["ডিবিএমএস"],
    "aws": ["এডব্লিউএস"],
    "os": ["ওএস"],
    "ui": ["ইউআই"],
    "id": ["আইডি"],
    "rest": ["রেস্ট"],
    # frameworks, tools, languages
    "react": ["রিয়্যাক্ট", "রিয়েক্ট", "রিঅ্যাক্ট", "রিয়াক্ট", "রিএক্ট"],
    "node": ["নোড"],
    "nodejs": ["নোডজেএস", "নোড জেএস", "নোড জে এস", "নর্ড জেস", "নোট জেএস", "নোড জেস"],
    "fastapi": ["ফাস্টএপিআই", "ফাস্ট এপিআই", "ফাস্ট এপি আই"],
    "supabase": ["সুপাবেস", "সুপাবেজ", "সুপারবেস"],
    "postgresql": ["পোস্টগ্রেএসকিউএল", "পোস্টগ্রেস", "পোস্টগ্রে", "পোস্টগ্রেসকিউএল",
                   "পোস্ট গ্রি স্কুয়েল", "পোস্ট ডিগ্রি এস কিউ এল", "পোস্টগ্রি স্কুয়েল"],
    "redis": ["রেডিস", "রেডিজ"],
    "docker": ["ডকার"],
    "container": ["কন্টেইনার", "কনটেইনার", "কন্টেনার"],
    "python": ["পাইথন"],
    "java": ["জাভা"],
    "javascript": ["জাভাস্ক্রিপ্ট", "জাভা স্ক্রিপ্ট"],
    "git": ["গিট"],
    "github": ["গিটহাব"],
    "leetcode": ["লিটকোড", "লিট কোড"],
    # concepts
    "database": ["ডাটাবেস", "ডেটাবেস", "ডাটাবেজ", "ডেটাবেজ", "ডেটা বেইজ", "ডেটাবেইজ", "ডাটা বেইজ", "ডাটাবেইজ"],
    "server": ["সার্ভার"],
    "frontend": ["ফ্রন্টএন্ড", "ফ্রন্ট এন্ড", "ফ্রন্টেন্ড"],
    "backend": ["ব্যাকএন্ড", "ব্যাক এন্ড", "ব্যাকেন্ড", "প্যাকেন্ড"],
    "process": ["প্রসেস", "প্রোসেস"],
    "thread": ["থ্রেড"],
    "memory": ["মেমোরি", "মেমরি"],
    "cache": ["ক্যাশ", "ক্যাশে", "ক্যাশি"],
    "index": ["ইনডেক্স", "ইন্ডেক্স"],
    "query": ["কোয়েরি", "কুয়েরি", "কোয়ারি", "ক্যোয়েরি"],
    "join": ["জয়েন"],
    "primary key": ["প্রাইমারি কি", "প্রাইমারি কী"],
    "foreign key": ["ফরেন কি", "ফরেন কী"],
    "normalization": ["নরমালাইজেশন"],
    "class": ["ক্লাস"],
    "object": ["অবজেক্ট"],
    "function": ["ফাংশন"],
    "inheritance": ["ইনহেরিটেন্স"],
    "polymorphism": ["পলিমরফিজম"],
    "encapsulation": ["এনক্যাপসুলেশন"],
    "abstraction": ["অ্যাবস্ট্রাকশন", "এবস্ট্রাকশন"],
    "array": ["অ্যারে", "এরে"],
    "linked list": ["লিংকড লিস্ট", "লিঙ্কড লিস্ট"],
    "stack": ["স্ট্যাক", "স্টেক"],
    "queue": ["কিউ"],
    "hash": ["হ্যাশ", "হ্যাশিং"],
    "algorithm": ["অ্যালগরিদম", "এলগরিদম", "অ্যালগোরিদম"],
    "recursion": ["রিকার্শন", "রিকারশন"],
    "binary search": ["বাইনারি সার্চ"],
    "deadlock": ["ডেডলক"],
    "race condition": ["রেস কন্ডিশন", "রেস কনডিশন", "রেইজ কন্ডিশন", "রেইস কন্ডিশন"],
    "authentication": ["অথেনটিকেশন", "অথেন্টিকেশন"],
    "deploy": ["ডিপ্লয়", "ডেপ্লয়"],
    "framework": ["ফ্রেমওয়ার্ক"],
    "load balancer": ["লোড ব্যালেন্সার", "লোড ব্যালান্সার"],
    "microservice": ["মাইক্রোসার্ভিস"],
}

# ---------------------------------------------------------------------------
# Normalization
# ---------------------------------------------------------------------------
_ZW = dict.fromkeys(map(ord, "\u200c\u200d\ufeff"), None)  # ZWNJ, ZWJ, BOM
_BN_RANGE = "\u0980-\u09ff"  # the Bangla Unicode block
_PUNCT = re.compile(rf"[^\w\s{_BN_RANGE}]")  # keep Latin, digits, Bangla


def normalize(text: str) -> str:
    """Lowercase, NFC, drop zero-width chars and punctuation, squeeze spaces."""
    text = unicodedata.normalize("NFC", text).translate(_ZW).lower()
    text = text.replace("।", " ").replace("-", " ")
    text = _PUNCT.sub(" ", text)
    return re.sub(r"\s+", " ", text).strip()


# ---------------------------------------------------------------------------
# Bangla -> rough Latin (for sound-alike matching only, not for display)
# ---------------------------------------------------------------------------
_CONS = {
    "ক": "k", "খ": "kh", "গ": "g", "ঘ": "gh", "ঙ": "ng", "চ": "ch", "ছ": "ch",
    "জ": "j", "ঝ": "jh", "ঞ": "n", "ট": "t", "ঠ": "th", "ড": "d", "ঢ": "dh",
    "ণ": "n", "ত": "t", "থ": "th", "দ": "d", "ধ": "dh", "ন": "n", "প": "p",
    "ফ": "f", "ব": "b", "ভ": "v", "ম": "m", "য": "j", "র": "r", "ল": "l",
    "শ": "sh", "ষ": "sh", "স": "s", "হ": "h", "ড়": "r", "ঢ়": "r", "য়": "y",
    "ৎ": "t", "ং": "ng", "ঃ": "h", "ঁ": "",
}
_VOWELS = {
    "অ": "o", "আ": "a", "ই": "i", "ঈ": "i", "উ": "u", "ঊ": "u", "ঋ": "ri",
    "এ": "e", "ঐ": "oi", "ও": "o", "ঔ": "ou",
    "া": "a", "ি": "i", "ী": "i", "ু": "u", "ূ": "u", "ৃ": "ri", "ে": "e",
    "ৈ": "oi", "ো": "o", "ৌ": "ou",
}
_BN_CHAR = re.compile(rf"[{_BN_RANGE}]")


# য় ড় ঢ় are stored decomposed after NFC (letter + nukta), so map both forms.
_NUKTA = [("\u09af\u09bc", "y"), ("\u09df", "y"), ("\u09a1\u09bc", "r"),
          ("\u09dc", "r"), ("\u09a2\u09bc", "r"), ("\u09dd", "r"), ("\u09bc", "")]


def romanize_bn(word: str) -> str:
    for a, b in _NUKTA:
        word = word.replace(a, b)
    word = word.replace("্য", "")  # ya-phala ("্য") is a vowel colouring, drop it
    out = []
    for ch in word:
        if ch in _CONS:
            out.append(_CONS[ch])
        elif ch in _VOWELS:
            out.append(_VOWELS[ch])
        elif ch == "্":  # hasant: no inherent vowel, nothing to add
            continue
        elif ch.isascii():
            out.append(ch)
    return "".join(out)


# Consonant skeleton, so vowel and spelling differences (c/k, ph/f, z/j,
# th/t) do not matter. Voiced and unvoiced pairs (t/d, k/g) stay distinct,
# otherwise unrelated words collide.
_SKEL_SUBS = [
    (r"ph", "f"), (r"ck", "k"), (r"qu", "k"), (r"x", "ks"),
    (r"c(?=[eiy])", "s"), (r"c", "k"), (r"q", "k"),
    (r"sh|ch|jh", "s"), (r"th|dh", "t"), (r"kh|gh", "k"), (r"bh", "b"),
    (r"ng", "n"),
]
_CLASS = str.maketrans({"v": "b", "z": "j"})


def skeleton(word: str) -> str:
    w = romanize_bn(word) if _BN_CHAR.search(word) else word.lower()
    for pat, rep in _SKEL_SUBS:
        w = re.sub(pat, rep, w)
    w = re.sub(r"[aeiouyhw0-9_]", "", w).translate(_CLASS)
    return re.sub(r"(.)\1+", r"\1", w)  # collapse doubles: "ll" -> "l"


def _ratio(a: str, b: str) -> float:
    return SequenceMatcher(None, a, b).ratio()


# ---------------------------------------------------------------------------
# Matching
# ---------------------------------------------------------------------------
# Bangla attaches case/plural endings to words: "থ্রেডগুলো", "ডকারে", "রিয়েক্টের".
BN_SUFFIXES = sorted({unicodedata.normalize("NFC", x) for x in [
                      "ে", "এ", "র", "ের", "এর", "কে", "তে", "টা", "টি", "টার", "টির", "টাকে", "টাতে",
                      "গুলো", "গুলি", "গুলোর", "গুলোতে", "দের", "ও", "ই", "য়", "য়ে",
                      "তেই", "েও", "েই", "িং", "সমূহ"]}, key=len, reverse=True)
EN_SUFFIXES = ["s", "es", "ing", "ed", "er", "ers"]


def _alias_forms(keyword: str) -> list[str]:
    kw = normalize(keyword)
    forms = {kw, kw.replace(" ", "")}
    for key in (kw, kw.replace(" ", "")):
        for a in TERM_ALIASES.get(key, []):
            a = normalize(a)
            forms.update({a, a.replace(" ", "")})
    return sorted(forms, key=len, reverse=True)


def _tok_eq(tok: str, form_tok: str, last: bool) -> bool:
    """Token equals form, allowing a grammatical ending on the last word."""
    if tok == form_tok:
        return True
    if not last or not tok.startswith(form_tok) or len(form_tok) < 2:
        return False
    rest = tok[len(form_tok):]
    return rest in (EN_SUFFIXES if form_tok.isascii() else BN_SUFFIXES)


def _contains_phrase(tokens: list[str], phrase: str) -> str | None:
    p = phrase.split()
    for i in range(len(tokens) - len(p) + 1):
        if all(_tok_eq(tokens[i + j], p[j], j == len(p) - 1) for j in range(len(p))):
            return " ".join(tokens[i:i + len(p)])
    return None


def _strip_suffix(tok: str) -> list[str]:
    """The token itself plus the token without a grammatical ending."""
    out = [tok]
    for suf in (EN_SUFFIXES if tok.isascii() else BN_SUFFIXES):
        if tok.endswith(suf) and len(tok) - len(suf) >= 2:
            out.append(tok[: -len(suf)])
    return out


def _fuzzy_token(tok: str, kw_tok: str) -> float:
    """0..1 similarity between one transcript token and one keyword token."""
    if len(kw_tok) < 4:  # short words / acronyms: aliases only, too risky
        return 0.0
    s_kw = skeleton(kw_tok)
    if len(s_kw) < 3:
        return 0.0
    best = 0.0
    for cand in _strip_suffix(tok):
        s_tok = skeleton(cand)
        if not s_tok:
            continue
        lat = romanize_bn(cand) if _BN_CHAR.search(cand) else cand
        lat_r = _ratio(lat, kw_tok)
        if not _BN_CHAR.search(cand):
            # A word typed in English is already spelled the way the keyword is, so only a small typo may match
            # ("databse" -> database). The consonant-skeleton rule below is for Bangla spellings: on English words it
            # matched "loves" to "leaves" and gave an off-topic answer a keyword.
            best = max(best, lat_r if lat_r >= 0.9 else 0.0)
            continue
        if s_tok == s_kw:
            score = 0.85 + 0.15 * lat_r
        else:
            score = 0.6 * _ratio(s_tok, s_kw) + 0.4 * lat_r
        best = max(best, score)
    return best


def match_keyword(transcript: str, keyword: str, fuzzy_threshold: float = 0.88) -> dict:
    """Find one English keyword in a (Bangla / mixed) transcript."""
    text = normalize(transcript)
    tokens = text.split()
    kw = normalize(keyword)

    if _contains_phrase(tokens, kw):
        return {"keyword": keyword, "found": True, "method": "exact", "matched": kw, "score": 1.0}
    for form in _alias_forms(keyword):
        hit = _contains_phrase(tokens, form)
        if hit:
            method = "exact" if form.isascii() else "alias"
            return {"keyword": keyword, "found": True, "method": method, "matched": hit, "score": 1.0}

    # fuzzy: slide over n-grams with the keyword's word count (and joined form)
    kw_toks = kw.split()
    n = len(kw_toks)
    best = (0.0, "")
    for i in range(len(tokens) - n + 1):
        window = tokens[i:i + n]
        s = sum(_fuzzy_token(t, k) for t, k in zip(window, kw_toks)) / n
        if s > best[0]:
            best = (s, " ".join(window))
    if n > 1:  # "racecondition" written as one word, or "ফ্রন্টএন্ড"
        joined = kw.replace(" ", "")
        for t in tokens:
            s = _fuzzy_token(t, joined)
            if s > best[0]:
                best = (s, t)
    found = best[0] >= fuzzy_threshold
    return {"keyword": keyword, "found": found, "method": "fuzzy" if found else None,
            "matched": best[1] if found else None, "score": round(best[0], 2)}


def match_keywords(transcript: str, keywords: list[str]) -> dict:
    results = [match_keyword(transcript, k) for k in keywords]
    caught = sum(r["found"] for r in results)
    return {"caught": caught, "total": len(keywords), "results": results}


def unify_terms(text: str) -> str:
    """Replace known Bangla-script tech terms with their English form.
    Used to compare transcripts fairly (e.g. for error rate) when one side
    writes 'React' and the other 'রিয়্যাক্ট'."""
    t = normalize(text)
    pairs = sorted(((normalize(a), k) for k, al in TERM_ALIASES.items() for a in al),
                   key=lambda p: len(p[0]), reverse=True)
    suf = "|".join(re.escape(x) for x in BN_SUFFIXES)
    for alias, eng in pairs:
        # whole word only, and drop a grammatical ending ("ডাটাবেসে" -> "database")
        t = re.sub(rf"(?<![{_BN_RANGE}\w]){re.escape(alias)}(?:{suf})?(?![{_BN_RANGE}\w])", eng, t)
    return t
