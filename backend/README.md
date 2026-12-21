# PrepNest API (FastAPI)

One Python service for CV parsing, question ranking, interview sessions, speech analysis and reports.
**Status: Day 2.** The session flow is real: `/session/start`, `/answer` and `/finish` run a state machine and save rows to Supabase. The analysis inside each answer (transcript, speech metrics, score) is still fixed stub data until Members 2 and 3 plug theirs into `app/services/analysis.py`.

The older GitHub-question server is still at `src/backend/server.py`. Member 2 moves its logic behind `POST /profile/github` on Day 2.

## Run locally

```bash
cd backend
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000
```

Open http://localhost:8000/docs to try every endpoint. The deployed Swagger UI is at https://prepnest-api-vbne.onrender.com/docs. Run the tests with `pytest`.

## Endpoints

| Endpoint | Input | Returns | Owner |
|---|---|---|---|
| `GET /health` | none | `ok`, `mode` | Member 1 |
| `POST /profile/cv` | multipart `file` (PDF or DOCX, 5 MB max) | skills, years of experience, projects | Member 2 |
| `POST /profile/github` | `{ "username" }` | languages, repos, skills | Member 2 |
| `POST /questions/plan` | `{ role, level, skills, num_questions }` | ranked questions with a reason each | Member 2 |
| `POST /session/start` | `{ user_id, role, level, language }` | `session_id`, first question, `audio_url` | Member 1 |
| `POST /session/{id}/answer` | multipart `audio`, `posture` (JSON string), `language` | transcript, speech metrics, score, next question, `done` | Members 3 and 2 |
| `POST /session/{id}/finish` | none | full report | Member 1 |
| `GET /reports/{id}` | none | report | Member 1 |

The exact shapes live in `app/schemas.py` (also `docs/openapi.json` and `/docs`). Change a shape only through a pull request and tell the team.

Values: role is `Developer`, `IT`, `Data Analyst`, `AI/ML` or `Product Manager`. Question type is `technical`, `HR` or `situational`; question source is `bank`, `cv`, `github` or `ai`. Level is `junior`, `mid` or `senior`. Language is `en` or `bn`. Rubric scores per answer (`content_correctness`, `relevance`, `completeness`, `structure`) are 0 to 5, where 0 means skipped or silent; `structure` is `null` when not applicable. Report and delivery scores are 0 to 100.

### Day 2: how the session flow works

- `app/services/sessions.py` is the state machine: `start` -> `answer` (x N) -> `finish`. The **server** owns the position, so `question_index` is ignored for real sessions. Answers are accepted one at a time per session; after the last answer, or after `finish`, another answer returns **409**. `finish` can be called early (the report covers the answers so far) and twice (same report back).
- `app/services/store.py` keeps open sessions in memory and, when `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are set, writes rows to `interview_sessions`, `session_answers` and `session_reports` (headline numbers are copied onto the session row at finish). Database writes are best effort: if one fails it is logged and the interview carries on. If the server restarts mid-interview, the session is rebuilt from its rows on the next call.
- A `user_id` that is not a uuid (for example `demo-user`) works but stays in memory only, because the tables reference `profiles.id`.
- `app/services/analysis.py` is the plug-in point. **Member 3 (done, see "Speech and voice" below):** real `transcript`, `speech_metrics`, `delivery_score` and `delivery_feedback` when `STT_URL` is set. **Member 2:** return the real rubric `score`. Set `stub=False` when nothing is fixed data any more; `Report.stub` follows it.
- `app/services/reporting.py` builds the report from the stored answers (formulas are in its docstring).
- With `API_MODE=live`, an unknown session or report id returns **404** instead of fixed demo data (stub mode keeps the old fallback so the frontend still works without a database).

### Rate limits and quota (Day 4, Member 1)

`POST /session/start` runs three checks before it creates a session (`app/services/limits.py`). A failed check answers **429** with a plain `detail` and a `Retry-After` header (seconds). The frontend shows the text on the setup page and does not fall back to the local flow, so the limit cannot be dodged by the fallback.

| Check | Default | Setting |
|---|---|---|
| Starts per client IP, last 10 minutes | 20 | `RATE_LIMIT_IP_PER_10MIN` |
| Starts per user, last 10 minutes | 5 | `RATE_LIMIT_USER_PER_10MIN` |
| Interviews per user, rolling 24 hours, free | 3 | `QUOTA_FREE_PER_DAY` |
| Interviews per user, rolling 24 hours, paid | 20 | `QUOTA_PAID_PER_DAY` |

- It is a safety cap for the speech service and the free Render instance, not the product rule. What the student sees and buys is still the balance in `src/api/quota.js`.
- Counting is in memory (one Render instance). After a restart a real user's last 24 hours are read back from `interview_sessions.started_at`.
- **Paid tier assumption:** a user is paid when `profiles.data.tier == "paid"` or `profiles.data.org` is set. Nothing writes `tier` yet: whoever confirms a payment must set it. An unreadable profile gets the paid limit, so a database hiccup never locks a customer out.
- `QUOTA_EXEMPT_USER_IDS` (default `demo-user`) skips the per-user limit and the quota. The IP limit still applies, so a demo from one venue network is capped at 20 starts per 10 minutes.
- The client IP is the `TRUSTED_PROXY_HOPS`-th entry from the right of `X-Forwarded-For` (Render adds the real address on the right; anything the caller wrote is on the left).
- `RATE_LIMIT_ENABLED=false` switches everything off. Tests run with it off; `tests/test_limits.py` turns it on.

### Offline demo mode (Day 4, Member 1)

When the network fails, the interview runs on **one pre-recorded session and cached audio** served from the browser. Only the backend calls are replaced; the room and the report page are the normal ones.

- Recording: `public/demo/session.json`, built by `python build_demo_session.py` from five written answers run through the real speech-metrics, delivery, keyword-rubric and report code. The report keeps `stub: true`, so the page shows the "Demo data" label. Rebuild it whenever scoring, delivery or reporting changes (`tests/test_demo_session.py` checks it is still valid).
- Audio: run once with the speech service up, then commit the files:
  `python speech-service/precache_tts.py https://<workspace>--prepnest-stt.modal.run --role Developer --save-dir public/demo/audio`.
  Without them the browser voice speaks the questions.
- It is used when (a) "Use the demo interview" is ticked on the setup page, or the page is opened with `?demo=1` (`?demo=0` clears it), (b) the browser is offline, or (c) `/health` fails fast with a network error. A server that is only waking up (no answer in 6 s) is **not** treated as offline.
- The app itself opens with Wi-Fi off through a service worker (`scripts/sw.template.js`, emitted as `dist/sw.js` by `vite build`; production only). It caches every built file, including the lazy interview pages, after **one online visit**.
- Limits: English only; answers are not analysed (each question returns its recorded reply, skipping included); an early End gives a report with the answers so far; offline, Chrome's speech recognition does not work, so the answer box switches to typing.

**Demo Day check (2 minutes, do it on the demo laptop):** open the production URL once online, wait for the page to finish, reload once; then turn Wi-Fi off, open `/interview/setup`, tick the demo box and play the five questions to the report. Do this on the same browser profile you will use on stage.

### Question ranking v2 and the answer test set (Day 4, Member 2)

- **All 5 roles.** `ROLE_MIX` in `app/services/ranking.py` sets the HR / situational slots per role (Product Manager gets 2 situational, because the bank has only 2 to 12 technical PM questions per level). A role + level group smaller than the interview borrows from the nearest level of the same role. The frontend now maps all 5 roles (`tech-pm` is new) and the onboarding offers Data / Business Analyst and Product Manager.
- **Difficulty progression.** `POST /questions/plan` returns the questions ordered easy to hard (HR before technical before situational at equal difficulty). During an interview, after a bank question with a real keyword score, `sessions._adapt_next` picks the next bank question: overall >= 3.5 harder (+1), < 2 easier (-1), otherwise the same. It only reorders the bank questions that are still waiting, so the total, the GitHub / CV / outro questions and every question being asked once never change. Stub scores and skipped answers never change the order.
- **"Why this question".** `Question.reason` = the skill-match sentence (unchanged, still starts with "Chosen because" when a profile skill matched) + one progression sentence ("Asked early..." / "Asked later..." / "Your last answer was strong, so this question is harder."). The room shows it under the question.
- **Answer test set.** `tests/data/answer_testset.csv` (20 answers: 5 good, 5 weak, 5 off-topic English, 5 Bangla) with the score range each must fall in. Run `python check_testset.py` for the table, or `pytest tests/test_answer_testset.py`. Findings and fixes are in the pull request description.

### Logs and errors

- Every request is logged as one line (`POST /session/<id>/answer -> 200 143ms`) with a request id. The id is sent back in the `X-Request-ID` response header; send your own header to trace a call from the browser. Search the Render logs for the id to see everything that request did. `LOG_LEVEL` and `DB_TIMEOUT_SEC` are in `.env.example`.
- Every error is `{"detail": "<readable text>", "request_id": "..."}`. `detail` is always a string; validation errors also carry an `errors` list. A crash returns a generic 500 and the details go to the log only.

### Stub behaviour to know about

- `/session/start` uses the question list the frontend sends; without one it starts the same 5 Developer questions.
- `/session/{id}/answer` has a **stub-only** form field `question_index` (0 to 4) saying which question was answered. Send it from the frontend for now; real sessions ignore it (the server tracks the position); it only matters for an unknown session id in stub mode. When `done` is `true`, call `/finish`.
- `audio_url` / `next_audio_url` are `null` while `STT_URL` is empty. Fall back to the browser's `speechSynthesis`, which stays as the permanent fallback.
- `/session/{id}/finish` and `/reports/{id}` return a report built from the stored answers. `"stub": true` stays until every part of the analysis is real. An unknown id gets the fixed demo report in stub mode.

### Speech and voice (Member 3)

The models run in a separate **speech service** (`speech-service/` at the repo root) on Modal (CPU, Starter plan credit), so this backend stays light: no torch, Whisper or ffmpeg, on Render or on your laptop.

- `STT_URL` (for example `https://<workspace>--prepnest-stt.modal.run`) switches on real transcripts. Empty = the stub transcript, so the app runs anywhere without it. `STT_ENABLED=false` is a kill switch.
- `app/services/stt.py` posts the answer clip to `STT_URL/transcribe` (httpx). If the service is down or slower than `STT_TIMEOUT_SEC` (240 s), the answer gets the stub transcript and the interview carries on. The service scales to zero when idle; the server pings it at start, and `/session/start` asks it for every question's voice, which starts it before the first answer.
- `app/services/speech.py` turns the result into `speech_metrics`: words, wpm, fillers (English and Bangla, `fillers.py`), pauses over 2 s (measured from the audio, not only word gaps), longest pause.
- `app/services/grammar.py`: English answers get `grammar_score`, `grammar_errors_per_100_words` and `grammar_tip` from the free LanguageTool public API (no key). Bangla answers get `null` (LanguageTool has no Bangla).
- `app/services/delivery.py`: `delivery_score` (0 to 100) and `delivery_feedback` (one or two plain tips, in Bangla for Bangla answers) from pace (target 120-160 wpm English, 95-135 Bangla), fillers, pauses, grammar and the answer's posture. The formula is in its docstring.
- `app/services/tts.py`: `audio_url` / `next_audio_url` point at `STT_URL/tts`, which speaks the question with an Edge neural voice and caches the MP3, so a repeated question costs nothing.
- Silent clip or blocked mic: no words, rubric 0, `delivery_score` null and a microphone tip in `delivery_feedback`. Under 10 s of speech: delivery capped at 60 with a "say more" tip.

## For Member 4: calling it from the frontend

Set `VITE_API_URL` (for example `http://localhost:8000`, later the Render URL) in `.env.local` and in the Vercel project settings.

```js
const API = import.meta.env.VITE_API_URL;

export async function sendAnswer(sessionId, blob, posture, questionIndex, language = 'en') {
  const form = new FormData();
  form.append('audio', blob, 'answer.webm');
  form.append('posture', JSON.stringify(posture));       // { upright_pct, eye_contact_pct, fidget_count, seconds }
  form.append('language', language);
  form.append('question_index', String(questionIndex));  // stub only
  const res = await fetch(`${API}/session/${sessionId}/answer`, { method: 'POST', body: form });
  if (!res.ok) throw new Error((await res.json()).detail ?? 'Request failed');
  return res.json();
}
```

Do not set a `Content-Type` header for `FormData`; the browser adds the boundary.

Interviewer voice: play `audio_url` (from `/session/start`) and `next_audio_url` (from `/answer`) when they are not null, and fall back to `speechSynthesis` if they are null or fail:

```js
function speakQuestion(question, audioUrl, lang) {
  if (!audioUrl) return speakWithBrowser(question.text, lang);
  const a = new Audio(audioUrl);
  a.onerror = () => speakWithBrowser(question.text, lang);
  a.play().catch(() => speakWithBrowser(question.text, lang));
}
```

Show `delivery_feedback` under each answer on the results page; it is already in the answer's language.
The report's `overall`, `answers` and `delivery` follow the fields the results page already renders, so mapping is mostly renaming.

## Deploy the stub (Member 1, Day 1)

**Render (recommended):** push to GitHub, then Render dashboard, New, Blueprint, pick this repo. `render.yaml` at the repo root sets everything. After deploy open `https://<service>.onrender.com/health`. The free plan sleeps after 15 minutes idle, so the first call is slow; warm it before demos.

**Railway:** New project, Deploy from GitHub, set the root directory to `backend`. `Procfile` provides the start command.

Then set `ALLOWED_ORIGINS` to include the Vercel URL, and share the public URL in the group chat.

## Database

Run `supabase/migrations/20261212000000_day1_sessions_answers_reports.sql` once in the Supabase SQL editor. It adds `interview_sessions`, `session_answers` and `session_reports`. The backend writes them with the `service_role` key (Day 2); the browser can only read its own rows. Put `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in the service's environment variables, never in git or the frontend.

## Layout

```
backend/
├── app/
│   ├── main.py          app, CORS, router wiring, /health
│   ├── config.py        environment settings
│   ├── schemas.py       the API contract (Pydantic models)
│   ├── stubs.py         fixed demo data; delete each stub as its endpoint goes live
│   ├── logging_setup.py request ids, request log line, one error format
│   ├── services/        sessions.py (state machine), store.py (memory + Supabase), analysis.py (plug-in point), reporting.py,
│   │                    stt.py + speech.py + grammar.py + delivery.py + tts.py + fillers.py (speech, Member 3)
│   └── routers/         profile.py, questions.py, session.py, reports.py
├── tests/test_contract.py, test_sessions_day2.py, test_speech.py, test_grammar.py, test_delivery.py, test_tts.py, test_edge_cases.py
├── requirements.txt, requirements-dev.txt, Procfile, .env.example
```
