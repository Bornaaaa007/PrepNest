"""Keyword scorer for interview answers (PrepNest).

Scores one transcript against one row of interview_answer_keywords.csv, using the
project's matcher (backend/app/services/keywords_bn.py) so Bangla-script
spellings of English terms ("রিয়্যাক্ট" -> react) count the same as English.

Setup: put this file and the two CSVs in backend/app/data/ (or anywhere; paths
default to this file's folder) and import it from the backend, e.g.

    from app.data import score_answer as sa     # or wherever you put it
    sa.load_aliases()                            # once, at startup
    rows = sa.load_keywords()
    result = sa.score(transcript, rows[question_id])

Quick check from backend/:  python app/data/score_answer.py 29 "200 means ok, 404 not found"

Scoring does not depend on how many questions an interview has: each answer is
scored 0-100 on its own; score_interview() just averages the answers it gets.
"""
from __future__ import annotations

import csv
import re
import sys
import unicodedata
from pathlib import Path

try:
    from app.services import keywords_bn as kb
except ImportError:  # run as a script from backend/app/data/
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
    from app.services import keywords_bn as kb

HERE = Path(__file__).resolve().parent
KEYWORDS_CSV = HERE / "interview_answer_keywords.csv"
ALIASES_CSV = HERE / "bn_term_aliases.csv"

# ---------------------------------------------------------------------------
# Canonical text form. The CSVs are stored in exactly this form, and every
# transcript goes through it too, so both sides always look the same.
# ---------------------------------------------------------------------------
_BN_DIGITS = str.maketrans("০১২৩৪৫৬৭৮৯", "0123456789")
_NUMBER_WORDS = {w: str(i) for i, w in enumerate(
    "zero one two three four five six seven eight nine ten eleven twelve thirteen "
    "fourteen fifteen sixteen seventeen eighteen nineteen twenty".split())}
_SYMBOLS = [  # spoken form of symbols STT may type; order matters (c++ before +)
    (r"(?<![a-z0-9])c\+\+", " cpp "), (r"(?<![a-z0-9])c#", " c sharp "),
    (r"\.net\b", " dot net"), (r"!=", " not equals "), (r"\+", " plus "),
    (r"\*", " times "), (r"\^", " to the "), (r"=", " equals "),
    (r">", " greater than "), (r"<", " less than "), (r"%", " percent "),
    (r"&", " and "), (r"_", " "),
]


def canon(text: str) -> str:
    """keywords_bn.normalize plus: no apostrophes (don't -> dont), symbols as words
    (n+1 -> n plus 1, c++ -> cpp), number words as digits (two -> 2), Bangla digits."""
    t = unicodedata.normalize("NFC", text or "").lower().translate(_BN_DIGITS)
    t = re.sub(r"['’‘`´]", "", t)
    for pat, rep in _SYMBOLS:
        t = re.sub(pat, rep, t)
    return " ".join(_NUMBER_WORDS.get(w, w) for w in kb.normalize(t).split())


# Linking words dropped before negative matching, so "stack is fifo", "stack follows
# fifo" and "stack হলো fifo" all become "stack fifo".
STOP = set("is are was were be a an the of its it has have had does do follows follow called "
           "actually basically হলো হয় হয়ে হচ্ছে একটা একটি এটা এটি এর আসলে মানে".split())
# A wrong claim right after one of these is being rejected, not made
# ("never blame others", "avoid select star"), so it is not penalised.
NEGATORS = set("not no never dont doesnt didnt isnt arent wasnt werent wont shouldnt cant "
               "cannot avoid without nor neither".split())

# Big-O phrases must not match inside a longer one: "o n" is not in "o n log n",
# "log n" is not in "n log n".
_CPLX_VOCAB = set("o of big order n m k v e h l w d log squared cubed times plus to the factorial "
                  "nm mn nk time space".split()) | {str(i) for i in range(10)}
_CPLX_MARK = set("o order log squared cubed times plus factorial nm mn nk".split())
_LEFT_BLOCK = set("n m k v log times plus into".split())
_RIGHT_BLOCK = set("log squared cubed times plus to into n m k factorial".split())
_EDGE = set("n m k v e h l log o 1".split())


_SENTENCE = re.compile(r"[.?!;।\n]+(?:\s+|$)")


def _content(tokens: list[str]) -> list[str]:
    return [t for t in tokens if t not in STOP]


def _is_complexity(phrase: str) -> bool:
    toks = phrase.split()
    return all(t in _CPLX_VOCAB for t in toks) and any(t in _CPLX_MARK for t in toks) \
        and (len(toks) > 1 or toks[0] in {"nm", "mn", "nk"})


def _tok_eq(tok: str, want: str, last: bool) -> bool:
    if tok == want:
        return True
    if not last or len(want) < 2 or not tok.startswith(want):
        return False
    return tok[len(want):] in (kb.EN_SUFFIXES if want.isascii() else kb.BN_SUFFIXES)


def _find(tokens: list[str], phrase: list[str], negation_guard: bool = False) -> bool:
    n = len(phrase)
    if not n:
        return False
    for i in range(len(tokens) - n + 1):
        if not all(_tok_eq(tokens[i + j], phrase[j], j == n - 1) for j in range(n)):
            continue
        if phrase[0] in _EDGE and i > 0 and tokens[i - 1] in _LEFT_BLOCK:
            continue
        if phrase[-1] in _EDGE and i + n < len(tokens) and tokens[i + n] in _RIGHT_BLOCK:
            continue
        if negation_guard and NEGATORS & set(tokens[max(0, i - 2):i]):
            continue
        return True
    return False


# ---------------------------------------------------------------------------
# Loading
# ---------------------------------------------------------------------------
_aliases_loaded = False


def load_aliases(path: str | Path = ALIASES_CSV) -> int:
    """Add bn_term_aliases.csv to keywords_bn.TERM_ALIASES. Safe to call twice."""
    global _aliases_loaded
    if _aliases_loaded:
        return 0
    added = 0
    with open(path, encoding="utf-8-sig", newline="") as f:
        for r in csv.DictReader(f):
            bn = [kb.normalize(a) for a in r["bn_transcription_aliases"].split("|") if a.strip()]
            if bn:
                have = kb.TERM_ALIASES.setdefault(canon(r["term"]), [])
                new = [a for a in bn if a not in have]
                have += new
                added += len(new)
    _aliases_loaded = True
    return added


def _split(cell: str, sep: str) -> list[str]:
    return [x for x in (p.strip() for p in cell.split(sep)) if x]


def load_keywords(path: str | Path = KEYWORDS_CSV) -> dict[int, dict]:
    """{bank_question_id: row}, with parsed lists added under _core/_support/_negative."""
    with open(path, encoding="utf-8-sig", newline="") as f:
        rows = {int(r["bank_question_id"]): r for r in csv.DictReader(f)}
    for r in rows.values():
        r["_core"] = [_split(g, "~") for g in _split(r["core_keywords"], "|")]
        r["_support"] = [_split(g, "~") for g in _split(r["support_keywords"], "|")]
        r["_negative"] = _split(r["negative_keywords"], "|")
    return rows


# ---------------------------------------------------------------------------
# Bangla-script terms -> English. Same result as keywords_bn.unify_terms, but the
# alias pattern is compiled once (unify_terms recompiles ~2,000 regexes per call
# once the alias CSV is loaded, which takes about half a second).
# ---------------------------------------------------------------------------
_unify_cache: tuple[int, re.Pattern, dict] | None = None


def unify(text: str) -> str:
    global _unify_cache
    size = sum(len(v) for v in kb.TERM_ALIASES.values())
    if _unify_cache is None or _unify_cache[0] != size:
        lookup = {}
        for eng, aliases in kb.TERM_ALIASES.items():
            for a in aliases:
                lookup.setdefault(kb.normalize(a), eng)
        alts = "|".join(re.escape(a) for a in sorted(lookup, key=len, reverse=True))
        suf = "|".join(re.escape(x) for x in kb.BN_SUFFIXES)
        bn = "\u0980-\u09ff"  # Bangla block, as in keywords_bn
        pat = re.compile(rf"(?<![{bn}\w])({alts})(?:{suf})?(?![{bn}\w])")
        _unify_cache = (size, pat, lookup)
    _, pat, lookup = _unify_cache
    return pat.sub(lambda m: lookup[m.group(1)], kb.normalize(text))


# ---------------------------------------------------------------------------
# Scoring
# ---------------------------------------------------------------------------
def _variant_hit(text: str, unified_toks: list[str], variant: str) -> bool:
    if _is_complexity(variant):
        return _find(unified_toks, variant.split())
    return kb.match_keyword(text, variant)["found"]


def score(transcript: str, row: dict) -> dict:
    """Score one answer 0-100 against one keyword row."""
    if "_core" not in row:  # a plain csv row: parse it
        row = {**row, "_core": [_split(g, "~") for g in _split(row["core_keywords"], "|")],
               "_support": [_split(g, "~") for g in _split(row["support_keywords"], "|")],
               "_negative": _split(row["negative_keywords"], "|")}
    text = canon(transcript)
    unified = canon(unify(text)).split()  # Bangla-script terms -> English
    # Wrong claims are looked for one sentence at a time, so "...such as IOException.
    # Unchecked exceptions..." is not read as "ioexception (is) unchecked".
    sentences = [_content(canon(unify(s)).split()) for s in _SENTENCE.split(transcript or "")]

    core = [g[0] for g in row["_core"] if any(_variant_hit(text, unified, v) for v in g)]
    sup = [g[0] for g in row["_support"] if any(_variant_hit(text, unified, v) for v in g)]
    neg = [n for n in row["_negative"]
           if any(_find(s, _content(canon(unify(n)).split()), negation_guard=True) for s in sentences)]

    req, cap = int(row["required_core"]), int(row["support_cap"])
    pos = 100 * (2 * min(len(core), req) + min(len(sup), cap)) / (2 * req + cap)
    pen = min(int(row["neg_penalty_each"]) * len(neg), int(row["neg_penalty_cap"]))
    return {"score": round(max(0.0, pos - pen), 1), "positive_pct": round(pos, 1), "penalty": pen,
            "core_hits": len(core), "support_hits": len(sup), "core_found": core,
            "support_found": sup, "negative_found": neg}


def score_interview(answers: list[tuple[int, str]], rows: dict[int, dict] | None = None) -> dict:
    """answers = [(bank_question_id, transcript), ...], any number of questions."""
    rows = rows or load_keywords()
    per = [{"bank_question_id": qid, **score(t, rows[qid])} for qid, t in answers]
    avg = round(sum(p["score"] for p in per) / len(per), 1) if per else 0.0
    return {"overall": avg, "questions": per}


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit('usage: python score_answer.py <bank_question_id> "<answer text>"')
    load_aliases()
    print(score(sys.argv[2], load_keywords()[int(sys.argv[1])]))
