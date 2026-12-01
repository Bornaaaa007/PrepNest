# PrepNest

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
- Onboarding: now profile-based (see "Alignment with requirements v1.1" below); it replaced major → employer → designation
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

## Part 4 (added): IELTS, analytics, billing, notifications, organization portal

| Feature | Where |
|---|---|
| IELTS hub with credits (separate from job-prep quota), band progress chart, history, full 4-section mock | `pages/Ielts.jsx` (`/ielts`) |
| Listening (browser text-to-speech, 2 plays), Reading (T/F/NG, MCQ, fill), auto-scored and converted to an estimated band | `pages/Ielts.jsx`, `data/ielts.js` |
| Writing Task 1 + 2 with four-criteria estimate; Speaking Parts 1-3 with voice or typed answers | `pages/Ielts.jsx`, `api/part4.js` |
| Full personal analytics: readiness score, trends, subject/difficulty accuracy, interview skills, practice plan. Locked until 5 MCQ + 5 interviews, with preview and a demo-data loader | `pages/Analytics.jsx` (`/analytics`) |
| Payment history, failed attempts, refund request, bank-transfer confirm (demo), VAT invoice (print / save as PDF) | `pages/Billing.jsx` (`/billing`, `/billing/invoice/:id`) |
| Notifications: bell, list, read/unread, per-type preferences, streak / reward / low balance / report / plan expiry / new student | `pages/Notifications.jsx`, `components/NotificationBell.jsx` |
| Organization portal v2: plan purchase and top-up, seat and session pools, code regenerate / delete / usage log / suspicious-activity flag, student search + filter + sort, student detail, batch analytics, CSV and PDF export, demo students | `pages/OrgPortal.jsx` |
| Mock API for all of the above | `api/part4.js` |
| Part 4 strings (English + Bangla) | `i18n/p4.en.js`, `i18n/p4.bn.js` |

Demo notes:
- IELTS: every new account has 3 credits; the IELTS pack (Tk 300, placeholder) adds 5 through checkout. Writing and speaking scoring is a keyword/heuristic estimate; the real build sends the text to an LLM with the IELTS rubric. Listening audio uses the browser voice. Pronunciation uses the speech-recognition confidence score when the browser provides it (Chrome/Edge), otherwise it is shown as "not measured".
- Analytics: on the Analytics page press "Load demo sessions" to fill the account with sample data. Demo rows show a "demo" badge on the dashboard.
- Organization: sign up as an organization, press "Approve (demo only)", buy a plan (placeholder prices), create a code, then use "Load 18 demo students" in the Students tab. Pay with any wallet number, or choose bank transfer and confirm it from the Billing tab.
- Payment demo rule from Part 2 still applies: an account number ending in 0000 is declined, and the failed attempt shows in billing history.
- Organization pools are shown and tracked in the portal. Deducting from the organization pool before a student's personal quota (FR-10.6) must be enforced on the server.

## Part 5 (in progress): Admin panel

Batch 1 (done):

| Feature | Where |
|---|---|
| Admin shell with sidebar, role guard (`RequireStaff`), platform admin vs content editor roles | `components/AdminLayout.jsx`, `components/Guards.jsx` |
| Overview: key counts, 14-day sign-up chart, work queues, recent audit entries | `pages/admin/AdminOverview.jsx` (`/admin`) |
| Users: search, filter, suspend / reactivate (suspended users cannot log in), adjust quota | `pages/admin/AdminUsers.jsx` (`/admin/users`) |
| Organizations: approve / reject / suspend with reason, detail view | `pages/admin/AdminOrgs.jsx` (`/admin/orgs`) |
| Question bank: filters, add / edit, approve / archive (single and bulk), CSV import with row validation and template, CSV export | `pages/admin/AdminQuestions.jsx` (`/admin/questions`) |
| Flagged questions: open / closed, fix (deep link to the editor), resolve or dismiss with note | `pages/admin/AdminFlags.jsx` (`/admin/flags`) |
| Mock API + audit log writer (every admin action is logged) | `api/admin.js` |
| Strings (English + Bangla) | `i18n/p5.en.js`, `i18n/p5.bn.js` |

Demo logins (log in at `/login`): `admin@prepnest.test` / `admin123` (full access) and `editor@prepnest.test` / `editor123` (editors only see Question bank and Flagged questions). Demo users, organizations, questions and flags are seeded on first open and marked "demo". Real sign-ups on this browser also appear in Users and Organizations. Questions a learner reports from a session appear in Flagged questions.

Not connected yet: approved admin questions are not yet served to MCQ sessions (those still read `data/questions.js`); wire `getQuestion` and `createMcqSession` to the approved bank when the backend exists.

Batch 2 (done):

| Feature | Where |
|---|---|
| Content catalog: majors, employers + designations, subjects + topics. Add, edit, archive / restore, English + Bangla names, question track | `pages/admin/AdminCatalog.jsx` (`/admin/catalog`, editors allowed) |
| Pricing and rules: personal plans, organization plans, top-up prices, free quotas and analytics unlock thresholds, coin and streak rules, validation, reset to defaults | `pages/admin/AdminPricing.jsx` (`/admin/pricing`) |
| Payments and reports: payment list with filters + CSV, refund queue (approve / deny with reason), bank transfer confirmation, revenue charts (daily, by method, by plan), usage report | `pages/admin/AdminPayments.jsx` (`/admin/payments`) |
| AI interview quality: auto-flags (low rating, very low score, many skipped, rating vs score mismatch, inflated score, posture noise), answer-level detail, mark fine or escalate with note | `pages/admin/AdminInterviews.jsx` (`/admin/interviews`) |
| Staff accounts: add staff, change role (admin / editor), deactivate. Guards: cannot change yourself, at least one active admin must remain | `pages/admin/AdminStaff.jsx` (`/admin/staff`) |
| Audit log: search, filter by person, CSV export | `pages/admin/AdminAudit.jsx` (`/admin/audit`) |
| Mock API (own store `vm_adm2`) | `api/admin2.js` |
| Strings (English + Bangla) | `i18n/p5b.en.js`, `i18n/p5b.bn.js` |

Notes:
- Real orders from the learner checkout appear in Payments next to demo orders. Approving a refund sets the real order to `refunded`, which the learner's Billing page shows.
- Pricing and rules changes are saved and audit-logged, but learner pages still read the built-in constants (`PLANS`, `COIN_RULES`, `FREE_*`). When the backend exists, serve this configuration to the learner app.
- Interview scoring in the demo is heuristic. The flags here are rule-based and meant to be replaced or supplemented by real LLM quality signals.
- The admin panel is now feature-complete against section 4.12 of the requirements (frontend with demo data).

## Part 6, batch 1 (done)

| Feature | Where |
|---|---|
| Approved admin questions are served to MCQ sessions; archived questions, subjects and topics are hidden but old results still open | `api/live.js`, `data/questions.js` |
| Admin catalog, plans, organization plans, top-up prices, free quotas, unlock thresholds and coin rules now apply to learner pages | `api/live.js` |
| Organization students use the organization allowance before personal sessions, with a notice when it runs out (FR-10.6) | `api/quota.js`, dashboard and setup pages |
| Optional two-factor login for organization admins, with one-time backup codes (FR-1.5) | `components/TwoFactorPanel.jsx`, `/org` Security tab, `pages/Auth.jsx` |
| Admin referral codes: all codes, usage log, suspicious flag, activate / deactivate with reason, CSV | `pages/admin/AdminCodes.jsx` (`/admin/codes`) |
| Admin sessions: MCQ and interview list, refund or cancel with reason, CSV | `pages/admin/AdminSessions.jsx` (`/admin/sessions`), `api/admin3.js` |

Demo notes:
- This replaces the earlier "not connected yet" notes about admin questions, pricing and catalog. Fixed marketing text (for example on the landing page) does not follow the quota settings yet.
- Two-factor demo code is `123456`. Seats go to students in joining order. Quota and 2FA checks must be enforced by the server in production.

## Part 6, batch 2 (done)

| Feature | Where |
|---|---|
| Camera posture detection (MediaPipe, in the browser): slouch, lean, looking away, out of frame; calibrates to the user's own position (FR-6.11) | `utils/posture.js`, `components/usePostureDetector.js` |
| Listening audio: plays a recording if one exists, else browser voices (separate voices per speaker where available), with progress and two plays | `components/ListeningPlayer.jsx`, `public/audio/README.md` |
| Math (KaTeX) and code in questions, options and explanations, with admin preview and 4 sample questions (FR-5.4) | `components/RichText.jsx`, `utils/rich.js` |
| Bangla: API errors and reward history translated, shared labels translated, `npm run check:i18n` | `i18n/messages.js`, `scripts/check-i18n.mjs` |
| Pages load on demand with a retry message; mobile fixes for the test screen | `App.jsx`, `components/PageOutlet.jsx`, `styles/global.css` |

Notes:
- The posture detector downloads its model from Google storage and its runtime from jsDelivr. To self-host, set `VITE_POSE_MODEL` and `VITE_POSE_WASM`. **It has not been tested with a real camera and model yet**; tune `THRESHOLDS` in `utils/posture.js` after trying it.
- No IELTS recording is included. Add `public/audio/ielts-L1.mp3`.
- Question text syntax: `` `code` ``, triple-backtick blocks, `$math$`, `$$display math$$`, `\$` for a dollar sign.
- Question content and subject names are shown in the language they were written in.

## Part 6, batch 3 (done)

| Feature | Where |
|---|---|
| Practice certificates (MCQ 70% on 10+ questions, or interview 70+), printable, with a verification page | `/certificates`, `/verify/:id`, `api/certificates.js` |
| Friend invite rewards with an invite link, paid after the friend's first real session (FR-9.3), amounts editable by admin | `/rewards`, `api/invites.js` |
| Admin success metrics with CSV export (section 11) | `/admin/metrics`, `api/metrics.js` |
| Duplicate question warnings in the editor, CSV import and question list (section 5) | `utils/similar.js` |
| Weak connection: offer audio-only interview, offline notice (NFR 6.2); analytics suggestions open the matching subject (FR-8.5) | `components/useNetwork.js` |

Demo notes: certificates, invites and verification only work with accounts in the same browser. A server must issue certificates and check invite abuse in production.

## Sidebar navigation
The top navbar is now a left sidebar (`components/Sidebar.jsx`) for visitors, learners, organizations and admins. At 960px and below it becomes a slide-in menu opened from a small top bar. Tests and the interview room stay full screen.

## Requirement gaps closed
| Feature | Where |
|---|---|
| Difficulty choice (FR-5.1); readiness result shifts the "recommended" mix toward easier questions (FR-4.4) | `/practice/setup`, `utils/mix.js` |
| Admin interview question bank: questions, model answers, scoring keywords (section 5) | `/admin/interview-bank`, `api/bank.js` |
| Excel (.xlsx) bulk import, alongside CSV (4.12) | `utils/xlsx.js` |
| Organization logo upload and display (FR-1.3) | `components/OrgLogo.jsx` |

## Not in this repo
The backend: real authentication, server-side quotas, payments, speech and AI scoring. The frontend uses demo data for all of these.

## Alignment with requirements v1.1 (in progress, small steps)

The requirements document moved to v1.1 (tech-first, profile-based onboarding, short/open-ended questions, expert-driven content). The code is being aligned one small slice at a time.

### Slice 1 (done): profile-based onboarding and level / role-fit check (4.3, 4.4)

| Requirement | Where |
|---|---|
| Profile replaces the major / employer / designation dropdowns: education (several entries), work experience or projects/internships for freshers, skills from a managed list plus free text (4.3) | `pages/Onboarding.jsx` |
| Target role: the 3 launch tech roles (Software Engineer, Data/ML Engineer, Networking/IT; final list to be decided) | `data/profile.js` (`targetRoles`) |
| Role-to-profile mapping: education fields and expected skills per role (FR-4.1) | `data/profile.js` |
| Experience level (Fresher / Junior / Mid) and role fit (Strong / Partial / Gap) derived from the profile (FR-4.2) | `deriveProfile()` in `data/profile.js` |
| Gap: suggested skills to build plus an optional basics quiz; the user can always continue (FR-4.3, FR-4.4) | Onboarding "level" step, `pages/Readiness.jsx` |
| Profile can be edited later and level / fit update on save (FR-3.1) | Profile page, "Edit profile" |
| Strings in English and Bangla | `i18n/p11.en.js`, `i18n/p11.bn.js` |

Saved shape: `user.prep = { track: 'tech', targetRole, education[], experience: { fresher, years, items[] }, skills[], extraSkills[], level, fit, readiness }`. The older fields (`major`, `employer`, `designation`) are still written from the profile so the dashboard, interview setup and certificates keep working.

Assumptions to confirm: level thresholds (under 1 year Fresher, 1 to under 3 Junior, 3+ Mid) and the fit score weights are in `deriveProfile()`. Accounts created before this change keep their old `prep` until they press "Edit profile".

### Slice 2 (done): level-aware practice and interview depth, tech-first landing (FR-4.4, FR-6.6, scope 1.4)

| Requirement | Where |
|---|---|
| The recommended difficulty mix follows the profile's experience level (Fresher: more easy, Junior: balanced, Mid: more hard). A basics-quiz gap still wins and makes the set easier | `utils/mix.js` (`pickQuestions(pool, count, { readiness, level })`), `api/index.js` |
| Setup page shows which rule adjusted the mix | `pages/McqSetup.jsx`, `i18n/p12.*.js` |
| Interview depth: sessions store `level`; Mid gets up to 3 follow-ups and is expected to answer longer before one is triggered | `DEPTH` and `needsFollowUp()` in `api/part3.js` |
| Landing copy and role chips are tech-first (BCS / bank mentions removed) | `pages/Landing.jsx`, `i18n/en.js`, `i18n/bn.js` |

Assumptions to confirm: the mix shares and the follow-up numbers in `DEPTH` are starting values.

### Still to align (suggested next slices)

1. ~~Use `prep.level` for difficulty and interview depth~~ (done in slice 2). Still open: interview question selection by level (needs level tags in `data/interviewBank.js`).
2. Question types: add `type` (mcq / short / open), `rubric`, expert reference and experience level to the question model and admin editor; only offer types the bank has (FR-5.3, FR-5.4).
3. Short / open-ended answers in practice sessions, graded with the interview rubric engine (FR-5.5); result split by question type (FR-8.3).
4. Expert contributors in the admin panel: onboarding, agreements, review assignments, attribution (4.12, 5.2).
5. Admin management of target roles, role-to-profile mappings and the skills list (4.12); today they are in `data/profile.js`.
6. Narrow the tech-only scope: landing is done; still to retire BCS / bank sample questions, `track.*` labels, the old catalog and the Public samples page.
7. Profile visibility to organizations only with student consent (section 7, FR-3.2); CV upload pre-filling the profile (FR-6.1).
