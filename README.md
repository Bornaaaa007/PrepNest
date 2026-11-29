# VivaMaze

Frontend for the Mock Interview & MCQ Platform. **Part 1 = foundation → working MCQ product.** Part 2 continues from here.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # production build in dist/
```

**Stack:** React 18 · Vite 5 · React Router 6 · plain CSS (tokens) · custom i18n · mock API on `localStorage`.

## Demo values (mock backend)

| What | Value |
|---|---|
| OTP code | `123456` |
| Referral codes | `DEMO100` (valid), `FULL001` (seats full), `OLD2020` (expired) |
| Free quota | 2 MCQ sessions, 1 interview |
| Reset demo data | DevTools → Application → Local Storage → clear |

## What is finished in Part 1

- Foundation: design tokens, UI kit, layouts, route guards, Bangla/English switcher, toasts, 30-min idle logout
- Public: landing (with a live sample question), pricing, sample questions, privacy, terms
- Auth: personal vs. organization chooser, personal sign-up with OTP, optional referral code (invalid / expired / full states and consent), organization sign-up, login, password reset, Google (demo button)
- Onboarding: major → employer → designation → session type
- MCQ: setup (practice, exam, topic-wise), session (timer, navigator, mark for review, pause/resume, negative marking, keyboard A–D and arrows, saved progress and resume), results with review, Mistake Notebook with retry, "report this question"
- Dashboard (quota, recent sessions, locked-analytics progress) and Profile (language, join/leave organization, download/delete data)

## Folder structure

```
src/
  api/index.js          ← mock API. Replace bodies with fetch() calls, keep the names
  components/
    ui.jsx              ← Button, Field, Modal, OtpInput, Badge, ProgressBar, EmptyState, Logo...
    Layouts.jsx         ← AppLayout (navbar+footer), AuthLayout, FocusLayout (tests)
    Guards.jsx          ← RequireAuth(role), RequirePrep, GuestOnly
    Toast.jsx, ReportModal.jsx, SampleQuestion.jsx
  context/AuthContext.jsx  ← user, signIn, signOut, update, idle timeout
  data/                 ← catalog.js (majors/employers/designations), questions.js (sample bank)
  i18n/                 ← en.js, bn.js, index.jsx
  pages/                ← one file per screen group
  styles/               ← tokens.css (colors, type, radii), global.css (components)
```

## Conventions

- **i18n:** `t('area.key')` for UI text; `tr({en, bn})` for catalog objects. Keys are grouped by prefix (`auth.`, `dash.`, `mcq.`, `res.`, `org.`, `err.`). Always add the key to **both** `en.js` and `bn.js`.
- **Styling:** use CSS variables from `tokens.css`. Brand: green `--green-900`, signal red `--red` for emphasis and errors. Use the existing classes (`.panel`, `.stat`, `.choice`, `.btn`) before adding new ones.
- **Forms:** use `<Field label error hint as="input|select|textarea" />` so labels and errors stay accessible.
- **Guards:** personal pages sit under `<RequireAuth role="personal">`; pages that need a chosen target also sit under `<RequirePrep>`.

## Handoff to Part 2

Placeholders already wired into routes, ready to be replaced:

| Route | Currently | Part 2 builds |
|---|---|---|
| `/interview/setup` | `ComingSoon` | CV upload, device check, consent, interview room, report |
| `/ielts` | `ComingSoon` | IELTS module |
| `/org` | `OrgHome` (pending approval) | Organization portal: plans, referral codes, students, analytics, export |
| `/pricing` | static | Real plans + checkout (bKash, Nagad, Rocket, card) |
| `/dashboard` | quota + recent + locked panel | Full analytics once 5 MCQ + 5 interviews are done |

Where Part 2 plugs in:

- The onboarding screen saves `user.prep = { major, employer, designation, track }`. Interview setup should read it.
- Cross-field check: add it in `Onboarding.jsx` after the designation step (compare `major` to the designation's expected majors), then reuse the MCQ components for the basics test.
- Quota: `user.quota = { mcq, interview }` is decremented in `api.createMcqSession`. Payments and organization pools should replace that logic server-side (org pool first, then personal).
- Coins/streaks, notifications, admin panel: not started.

## API contract (what the mock stands in for)

All functions in `src/api/index.js` map to REST endpoints. Suggested mapping:

| Function | Endpoint |
|---|---|
| `sendOtp`, `verifyOtp` | `POST /auth/otp/send`, `POST /auth/otp/verify` |
| `signupPersonal`, `signupOrg`, `login`, `resetPassword` | `POST /auth/signup`, `/auth/signup-org`, `/auth/login`, `/auth/reset` |
| `validateReferral`, `joinOrganization`, `leaveOrganization` | `GET /referrals/:code`, `POST /me/organization`, `DELETE /me/organization` |
| `getUser`, `updateUser`, `deleteAccount`, `exportUserData` | `GET/PATCH/DELETE /me`, `GET /me/export` |
| `createMcqSession`, `createRetrySession`, `getSession`, `saveSession`, `submitSession` | `POST /mcq/sessions`, `POST /mcq/sessions/retry`, `GET/PUT /mcq/sessions/:id`, `POST /mcq/sessions/:id/submit` |
| `listResults`, `getResult`, `getMistakes`, `removeMistake` | `GET /mcq/results`, `GET /mcq/results/:id`, `GET/DELETE /mcq/mistakes` |
| `reportQuestion` | `POST /questions/:id/report` |

Question shape: `{ id, tracks, subject, topic, difficulty, lang: 'en'|'bn', text, options[4], answer, explanation, source }`.
Note: in production the correct `answer` should not be sent to the client in exam mode until submit.

## Known limits (mock only)

- Passwords are base64 in localStorage, for demo only. OTP and Google sign-in are fake.
- Organization logo is not uploaded, only its file name is stored.
- Question bank is ~30 sample questions, so topic sessions can be short.
- No automated UI tests yet (the API logic was smoke-tested).

## Part 3 (added): readiness check, AI mock interview, rewards

| Feature | Where |
|---|---|
| Cross-field readiness check (major vs designation, basics quiz, Ready / Needs basics / Not ready) | `pages/Readiness.jsx`, `data/basics.js`, `expectations` in `data/catalog.js` |
| Interview setup: CV upload + editable parsed fields, device check, consent, optional recording | `pages/InterviewSetup.jsx` |
| Interview room: mascot, TTS, speech-to-text (typed fallback), subtitles, repeat/skip/pause/end, follow-ups, live pace, rate-limited posture alerts, resume after refresh | `pages/InterviewRoom.jsx`, `components/Mascot.jsx` |
| Interview report: overall score, answer-by-answer rubric, delivery metrics, English grammar/fluency, transcript, recording, rating | `pages/InterviewReport.jsx` |
| Coins, daily streak (BD time), 30-day reward, redeem, history | `pages/Rewards.jsx`, `components/RewardCard.jsx` |
| Mock API for all of the above (swap for `fetch()`) | `api/part3.js` |

Demo notes: interview scoring is keyword/heuristic only; posture detection is simulated by buttons (real build: MediaPipe in the browser); recordings live in memory until the tab closes; the Rewards page has demo tools to skip days and set the streak. Speech works best in Chrome or Edge.

Routes added: `/readiness`, `/interview/room/:id`, `/interview/report/:id`, `/rewards`.

## Still to build
IELTS module, full personal analytics, organization portal (plans, seats, student detail, batch analytics, PDF), payment history and invoices, notifications, admin panel.
