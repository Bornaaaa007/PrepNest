"""Per-question Whisper hints and the tech-term fix-up (services/stt_hints.py), and how speech.analyse uses them."""
import httpx
from fastapi.testclient import TestClient

from app import config
from app.main import app
from app.schemas import Question
from app.services import speech, stt, stt_hints

client = TestClient(app)


def bank(qid: int) -> Question:
    return Question(id=f"bank_{qid}", text="x", type="technical", difficulty=2, source="bank", reason="r")


def test_english_hint_lists_the_questions_keywords():
    p = stt_hints.hint_prompt(bank(106), "en")  # "What is a JWT ...?"
    assert p.startswith("Topics: JWT, ") and p.endswith(".")
    assert "header" in p and "signature" in p


def test_bangla_hint_uses_the_mixed_language_template():
    p = stt_hints.hint_prompt(bank(106), "bn")
    assert p.startswith("আমি JWT, ") and p.endswith(" নিয়ে কথা বলছি।")


def test_hint_is_short_and_display_cased():
    for qid in (21, 42, 45, 71, 146, 196, 271, 322):
        terms = stt_hints.question_terms(bank(qid))
        assert 0 < len(terms) <= stt_hints.MAX_TERMS
        assert len(", ".join(terms)) <= stt_hints.MAX_TERM_CHARS
        assert all(len(t.split()) <= stt_hints.MAX_TERM_WORDS and t.isascii() for t in terms)
    assert "HTTPS" in stt_hints.question_terms(bank(21)) and "pod" in stt_hints.hint_prompt(bank(271), "en")


def test_no_hint_without_keywords():
    cv = Question(id="cv_1", text="Tell me about X", type="technical", difficulty=2, source="cv", reason="r")
    assert stt_hints.hint_prompt(cv, "en") is None
    assert stt_hints.hint_prompt(bank(999999), "bn") is None
    assert stt_hints.hint_prompt(None, "en") is None


def test_bangla_script_terms_become_english():
    fixed = stt_hints.fix_terms("আমি জাভাস্ক্রিপ্টে কাজ করি, ডাটাবেসে পোস্টগ্রেস আর রিয়েক্টের হুক।", "bn")
    assert fixed == "আমি JavaScript এ কাজ করি, database এ PostgreSQL আর React এর hook।"
    assert stt_hints.fix_terms("আমি এপিআই বানিয়েছি জেসন দিয়ে", "bn") == "আমি API বানিয়েছি JSON দিয়ে"


def test_sound_alikes_need_the_question():
    assert stt_hints.fix_terms("স্টেটলেস সিক্রেটে", "bn", bank(106)) == "stateless secret এ"
    assert stt_hints.fix_terms("স্টেটলেস সিক্রেটে", "bn") == "স্টেটলেস সিক্রেটে"


def test_aliases_found_in_test_transcripts():
    # BanglaASR spellings from the Dec 14 test clips, added to bn_term_aliases.csv
    assert stt_hints.fix_terms("ফ্র্যাড গুলো শেড ম্যামরি ব্যবহার করে", "bn") == "thread গুলো shared memory ব্যবহার করে"
    assert stt_hints.fix_terms("ওয়েস কন্ডেশন ঠেকাতে মুডেটস বা লক", "bn") == "race condition ঠেকাতে mutex বা lock"


def test_ordinary_bangla_words_are_left_alone():
    text = "ও এন সময় লাগে। তুমি কি জানো? আমি ও যাব।"
    assert stt_hints.fix_terms(text, "bn") == text


def test_english_mishearings_are_fixed():
    assert stt_hints.fix_terms("I used my sequel with node js on cuber netties", "en") == \
        "I used MySQL with Node.js on Kubernetes"


def test_ambiguous_english_fix_only_when_the_question_asks_for_it():
    assert stt_hints.fix_terms("I told Jason about it", "en") == "I told Jason about it"
    assert stt_hints.fix_terms("the API returns jason", "en", bank(106)) == "the API returns JSON"  # JWT question


def test_fix_terms_never_raises(monkeypatch):
    monkeypatch.setattr(stt_hints, "fix_bangla", lambda t: 1 / 0)
    assert stt_hints.fix_terms("ডাটাবেস", "bn") == "ডাটাবেস"


# ---- wiring: the prompt goes to the speech service, the fix-up comes back in the transcript

URL = "https://prepnest--prepnest-stt.modal.run"
SAID = "JWT স্টেটলেস আর ক্লেইমস থাকে"
RESULT = {"text": SAID, "words": [{"word": w, "start": i, "end": i + 0.5} for i, w in enumerate(SAID.split())], "duration": 4.0, "language": "bn", "silences": []}


def _service(monkeypatch, seen):
    def handler(request: httpx.Request):
        seen.append(request.read())
        return httpx.Response(200, json=RESULT)

    monkeypatch.setattr(config, "STT_ENABLED", True)
    monkeypatch.setattr(config, "STT_URL", URL)
    monkeypatch.setattr(stt, "_client", httpx.AsyncClient(transport=httpx.MockTransport(handler)))


def test_analyse_sends_the_hint_and_fixes_the_transcript(monkeypatch):
    import asyncio

    seen = []
    _service(monkeypatch, seen)
    out = asyncio.run(speech.analyse(b"audio", "a.webm", "bn", question=bank(106)))
    assert b'name="prompt"' in seen[0] and "আমি JWT, ".encode() in seen[0]
    assert out["transcript"] == "JWT stateless আর claims থাকে"  # sound-alikes of this question's keywords


def test_old_callers_send_no_prompt(monkeypatch):
    import asyncio

    seen = []
    _service(monkeypatch, seen)
    out = asyncio.run(speech.analyse(b"audio", "a.webm", "bn"))  # no question: same request as before
    assert b'name="prompt"' not in seen[0]
    assert out["transcript"] == SAID  # no keyword list to compare against


def test_session_answer_sends_the_questions_hint(monkeypatch):
    seen = []
    _service(monkeypatch, seen)
    s = client.post("/session/start", json={"user_id": "u1", "role": "Developer", "level": "junior"}).json()
    r = client.post(f"/session/{s['session_id']}/answer", files={"audio": ("a.webm", b"x", "audio/webm")},
                    data={"language": "en"})
    assert r.status_code == 200 and seen
    q = s["question"]
    if q["source"] == "bank" and stt_hints.question_terms(Question(**q)):
        assert b'name="prompt"' in seen[0] and b"Topics: " in seen[0]
