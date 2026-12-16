"""Prints the keyword score of every answer in tests/data/answer_testset.csv next to the range it should fall in.

    cd backend
    python check_testset.py

Exit code 1 if any answer is outside its range, so it can also run in CI. The same file is checked by
tests/test_answer_testset.py. To add a case, add a row to the CSV (question_id is the bank id from
interview_answer_keywords.csv; kind is good, weak, off_topic, bangla_good, bangla_weak or bangla_off_topic).
"""
import csv
import sys
from collections import defaultdict
from pathlib import Path

from app.data import score_answer as sa

CSV = Path(__file__).parent / "tests" / "data" / "answer_testset.csv"


def run():
    sa.load_aliases()
    rows = sa.load_keywords()
    results = []
    for a in csv.DictReader(CSV.open(encoding="utf-8-sig")):
        r = sa.score(a["transcript"], rows[int(a["question_id"])])
        lo, hi = float(a["min_score"]), float(a["max_score"])
        results.append({**a, **r, "ok": lo <= r["score"] <= hi})
    return results


if __name__ == "__main__":
    results = run()
    print(f"{'#':>2} {'kind':<17}{'Q':>4} {'score':>6}  {'range':<9} core found / wrong claims")
    for r in results:
        print(f"{r['id']:>2} {r['kind']:<17}{r['question_id']:>4} {r['score']:>6}  {r['min_score'] + '-' + r['max_score']:<9} "
              f"{'ok ' if r['ok'] else 'OUT'} {r['core_found']} {r['negative_found'] or ''}")
    by = defaultdict(list)
    for r in results:
        by[r["kind"]].append(r["score"])
    print("\naverage by kind:", {k: round(sum(v) / len(v), 1) for k, v in by.items()})
    bad = [r for r in results if not r["ok"]]
    print(f"\n{len(results) - len(bad)}/{len(results)} answers inside their range")
    sys.exit(1 if bad else 0)
