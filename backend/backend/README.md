# PrepNest API (FastAPI)

One Python service for CV parsing, question ranking, interview sessions, speech analysis and reports.
**Status: Day 1 stub.** Every endpoint returns fixed JSON in the final shape, so the frontend can build against it now.

The older GitHub-question server is still at `src/backend/server.py`. Member 2 moves its logic behind `POST /profile/github` on Day 2.

## Run locally

```bash
cd backend
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000
```

Open http://localhost:8000/docs to try every endpoint. Run the tests with `pytest`.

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

### Stub behaviour to know about

- `/session/start` always starts the same 5 Developer questions. Nothing is stored yet.
- `/session/{id}/answer` has a **stub-only** form field `question_index` (0 to 4) saying which question was answered. Send it from the frontend for now; it is removed on Day 2 when the server tracks the session. When `done` is `true`, call `/finish`.
- `audio_url` is `null` until the interviewer voice exists (Day 3). Fall back to the browser's `speechSynthesis`, which stays as the permanent fallback.
- `/session/{id}/finish` and `/reports/{id}` return the same fixed report (`"stub": true`), using the id you pass.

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
│   └── routers/         profile.py, questions.py, session.py, reports.py
├── tests/test_contract.py
├── requirements.txt, requirements-dev.txt, Procfile, .env.example
```
