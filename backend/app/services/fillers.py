"""
Filler-word counting for English and Bangla transcripts.

    count_fillers("Umm, so, uh, process is...", "en")   -> {"umm": 1, "uh": 1}
    count_fillers("মানে, process হলো... আসলে", "bn")     -> {"মানে": 1, "আসলে": 1}

Bangla answers are often mixed with English, so "bn" also counts English fillers.
Words like "so" and "like" are left out on purpose: they are fillers only some
of the time, and counting every one would punish normal sentences.
"""
from __future__ import annotations

import re
import unicodedata

# canonical form -> spellings that count as it
EN_FILLERS: dict[str, list[str]] = {
    "um": ["um", "umm", "ummm", "uhm", "hmm", "hm", "mm"],
    "uh": ["uh", "uhh", "uhhh", "er", "erm", "ah", "ahh"],
    "you know": ["you know"],
    "i mean": ["i mean"],
    "basically": ["basically"],
    "actually": ["actually"],
}

BN_FILLERS: dict[str, list[str]] = {
    "মানে": ["মানে"],          # "I mean"
    "আসলে": ["আসলে"],          # "actually"
    "উম": ["উম", "উমম", "উম্", "উঁম", "হুম", "হুমম", "হুঁ"],  # um, hmm
    "আ": ["আ", "আআ", "অ্যা", "এ্যা"],                     # uh
    "ইয়ে": ["ইয়ে"],             # "er, what's it"
    "মানে হচ্ছে": ["মানে হচ্ছে"],  # "what I mean is"
    "কি বলব": ["কি বলব", "কী বলব"],  # "how do I put it"
    "আচ্ছা": ["আচ্ছা"],          # "okay so"
}


def _norm(text: str) -> str:
    text = unicodedata.normalize("NFC", text).lower()
    text = re.sub(r"[^\w\s\u0980-\u09ff]", " ", text.replace("\u0964", " "))  # \u0964 = "।"
    return re.sub(r"\s+", " ", text).strip()


def count_fillers(text: str, language: str = "en") -> dict[str, int]:
    """Count filler words in a transcript. Returns {filler: count}, only non-zero."""
    tokens = _norm(text).split()
    tables = [EN_FILLERS] + ([BN_FILLERS] if language == "bn" else [])
    counts: dict[str, int] = {}
    used = [False] * len(tokens)
    # longest spellings first, so "মানে হচ্ছে" is not also counted as "মানে"
    spellings = sorted(((_norm(s).split(), canon) for table in tables
                        for canon, forms in table.items() for s in forms),
                       key=lambda p: len(p[0]), reverse=True)
    for words, canon in spellings:
        n = len(words)
        for i in range(len(tokens) - n + 1):
            if tokens[i:i + n] == words and not any(used[i:i + n]):
                counts[canon] = counts.get(canon, 0) + 1
                for j in range(i, i + n):
                    used[j] = True
    return counts
