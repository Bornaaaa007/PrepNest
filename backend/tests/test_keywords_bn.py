"""Checks keyword matching on Bangla / mixed transcripts, and filler counting."""
import pytest

from app.services.fillers import count_fillers
from app.services.keywords_bn import match_keyword, match_keywords, unify_terms


@pytest.mark.parametrize("text, keyword", [
    ("আমি রিয়্যাক্ট আর ফাস্ট এপিআই দিয়ে কাজ করি", "react"),
    ("আমি রিয়্যাক্ট আর ফাস্ট এপিআই দিয়ে কাজ করি", "fastapi"),
    ("I used React and Docker", "docker"),
    ("ডকারে ডিপ্লয় করি", "docker"),
    ("থ্রেডগুলো একই মেমোরি শেয়ার করে", "thread"),
    ("রেসকন্ডিশন হয়", "race condition"),
    ("রেইজ কন্ডিশনে খেয়াল রাখতে হয়", "race condition"),
    ("নর্ড জেস নিয়ে কাজ করি", "nodejs"),
    ("পোস্ট গ্রি স্কুয়েল দিয়ে", "postgresql"),
    ("পোস্ট ডিগ্রি এস কিউ এল দিয়ে", "postgresql"),
    ("ডেটা বেইজে ইনডেক্স", "database"),
    ("ডেটাবেইজে ইনডেক্স", "database"),
    ("ক্যোয়েরি ফাস্ট হয়", "query"),
    ("প্যাকেন্ড টা ডকার দিয়ে", "backend"),
    ("অ্যাপ টাকে কন্টেইনারে রাখি", "container"),
    ("ইনডেক্সিং করলে", "index"),
    ("কুবারনেটিস", "kubernetes"),
])
def test_finds_keyword(text, keyword):
    assert match_keyword(text, keyword)["found"]


@pytest.mark.parametrize("text, keyword", [
    ("আমি ভাত খাই আর ঘুমাই", "react"),
    ("আমি ভাত খাই আর ঘুমাই", "docker"),
    ("আমি প্রশ্ন করি", "process"),
    ("আমার বাড়ি ঢাকায়", "api"),
    ("Rits are much higher than writes", "reads"),
])
def test_no_false_match(text, keyword):
    assert not match_keyword(text, keyword)["found"]


def test_match_keywords_counts():
    r = match_keywords("আমি রিয়্যাক্ট আর পাইথন জানি", ["react", "python", "docker"])
    assert (r["caught"], r["total"]) == (2, 3)


def test_unify_terms():
    assert unify_terms("রিয়্যাক্ট আর ডাটাবেসে") == "react আর database"


def test_bangla_fillers():
    c = count_fillers("মানে, process হলো... আসলে উম thread মানে হচ্ছে ছোট অংশ", "bn")
    assert c == {"মানে": 1, "আসলে": 1, "উম": 1, "মানে হচ্ছে": 1}


def test_english_fillers():
    assert count_fillers("Umm, so, uh, process is a program. Um, threads...", "en") == {"um": 2, "uh": 1}
