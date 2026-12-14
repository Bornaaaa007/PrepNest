import csv
from app.data import score_answer as sa
sa.load_aliases(); rows = sa.load_keywords()
for a in csv.DictReader(open("answers.csv", encoding="utf-8-sig")):
    qid = int(a["question_id"].removeprefix("bank_"))
    r = sa.score(a["transcript"], rows[qid])
    missed = [g for g in rows[qid]["_core"] if g[0] not in r["core_found"]]
    print(f"\nQ{qid} {rows[qid]['question_text']}\nANSWER: {a['transcript']}")
    print("score:", r["score"], "| found:", r["core_found"], "| wrong:", r["negative_found"])
    print("missed core groups:", missed)