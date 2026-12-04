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

### Slice 3 (done): question types, rubric, expert reference and level in the question model and admin editor (FR-5.3, FR-5.4)

| Requirement | Where |
|---|---|
| Question model: `type` (`mcq` / `short` / `open`), `level` (`all` / `fresher` / `junior` / `mid`), `reference` (expert reference answer) and `rubric` (array of criteria). A question with no `type` is an MCQ, so old data keeps working | `data/questionTypes.js`, `api/admin.js` (`validateQuestion`, `shapeQuestion`) |
| Editor: type and level selectors; MCQ shows options + correct answer; short / open show reference answer + rubric (one criterion per line). Short / open need a reference of 10+ characters and at least 2 criteria, and are stored with no options | `pages/admin/AdminQuestions.jsx` |
| Question list: type badge, level in the meta column, and a type filter that lists only the types the bank actually has | `pages/admin/AdminQuestions.jsx` |
| CSV / Excel import and CSV export: new columns `type`, `level`, `reference`, `rubric` (criteria separated by `\|`). Old files without them still import as MCQs. The template has an MCQ row and a short-answer row. Export now has a header row | `api/admin.js` (`CSV_HEADER`, `csvToQuestions`) |
| Duplicate warnings also work for questions without options (compared by wording) | `utils/similar.js` |
| Learner side offers only types the bank has **and** a session can run (`offeredTypes`). Today that is MCQ only, so the type selector in practice setup stays hidden. MCQ sessions, topic lists, public samples and the analytics demo ignore non-MCQ questions | `data/questionTypes.js` (`SESSION_TYPES`), `pages/McqSetup.jsx`, `api/index.js`, `data/questions.js` |
| Strings in English and Bangla | `i18n/p13.en.js`, `i18n/p13.bn.js` |

Notes:
- Short / open practice is switched on in slice 4 below.
- `level` is stored and editable but does not yet influence which questions a learner gets. Interview question selection by level is the open part of item 1.
- Two sample written-answer drafts are added to the admin seed. An admin store seeded before this update keeps its old rows; use the admin demo reset to see them.
- `rubric` is plain text criteria for now. The interview rubric engine in `api/part3.js` is keyword-based and will need to read these when item 3 is built.

### Slice 4 (done): short / open answers in practice sessions (FR-5.5) and result split by type (FR-8.3)

| Requirement | Where |
|---|---|
| Practice setup shows a question-type choice (Multiple choice / Short / Open-ended) only when the bank has more than one type for the track; negative marking applies to MCQ only | `pages/McqSetup.jsx`, `SESSION_TYPES` in `data/questionTypes.js` |
| Session screen: text box for written questions; in practice mode "Check answer" shows rubric ticks and the expert reference; in exam mode feedback waits for submit. Exam time is 3 min per written question | `pages/McqSession.jsx`, `api/index.js` |
| Grader: every rubric criterion is checked, then the interview scoring engine (`scoreAnswer`, now exported from `api/part3.js`) adds keyword, length and structure scores. 60/100 or more counts as correct | `api/written.js` |
| Results: score per answer, rubric ticks, reference answer, and a "Result by question type" panel. Result stores `byType` and each item stores `type`, `points` and `grade` | `pages/McqResult.jsx`, `submitSession` in `api/index.js` |
| Mistake Notebook stays multiple-choice only | `api/index.js` |

Notes: grading is a keyword heuristic for the demo (a criterion counts as met when about a third of its words appear in the answer), so it is lenient. The real build should send answer + rubric + reference to an LLM. Two approved tech samples (short, open) are seeded; an admin store from before this update needs the demo reset to show them. Old results have no `byType`, so the panel is simply hidden for them.

### Slice 5 (done): expert contributors (4.12, 5.2)

| Requirement | Where |
|---|---|
| Admin page "Experts" (platform admins only): invite an expert (name, email, area, organization), list with status Onboarding / Active / Deactivated | `pages/admin/AdminExperts.jsx` (`/admin/experts`), `api/experts.js` |
| Onboarding: an expert becomes **Active** only when the profile is verified **and** the current contributor agreement is signed. Bumping `AGREEMENT_VERSION` marks older signatures "Outdated" and the expert drops back to Onboarding | `statusOf()` in `api/experts.js` |
| Review assignments: assign pending questions to an active expert; duplicates and non-active experts are refused; an expert with open reviews cannot be deactivated. Recording a review: Approve (also approves the question in the bank) or Changes needed (note required) | Review assignments tab, `assignReview`, `recordReview` |
| Attribution: each question can credit a contributing expert; learners see "Contributed by ..." in sessions and result review. An expert marked "Credit anonymously" appears as "PrepNest expert" | question editor, `creditFor()`, `credit` field on the question |
| Every action is written to the audit log | `addAudit` calls in `api/experts.js` |
| Strings in English and Bangla | `i18n/p15.en.js`, `i18n/p15.bn.js` |

Notes:
- Demo only: the admin records verification, the signed agreement and the review result on the expert's behalf. The real build needs an invite email, e-signature and an expert portal where the expert logs in and reviews.
- `credit` is copied onto the question when it is saved. If an expert later switches to anonymous or is renamed, re-save their questions to update the credit.
- Experts are separate from staff accounts (`/admin/staff`); they cannot log in yet. Areas of expertise are a fixed list (`AREAS` in `api/experts.js`), to be managed together with item 5.
- Four demo experts and one open review (for the pending draft `qp_1`) are seeded in the `vm_experts` store.
- Still open from slice 4: the Analytics page does not yet split accuracy by question type.

### Slice 6 (done): admin management of roles, role-to-profile mapping and skills (4.12, FR-4.1)

| Requirement | Where |
|---|---|
| Admin page "Roles and skills" (admins and editors): add, edit, archive / restore target roles and skills, English + Bangla names | `pages/admin/AdminRoles.jsx` (`/admin/roles`), `api/profilecfg.js` |
| Role-to-profile mapping: each role has the education fields that fit and the skills it expects, plus the designation it uses for interview questions and basics checks | role editor |
| Learner side follows the admin settings: onboarding shows only active roles and skills; level / role-fit uses the saved mapping | `api/live.js`, `data/profile.js` (`targetRoles`, `skillList` = active; `roleBank`, `skillBank` = all) |
| Guards: a role needs 4+ active skills (the fit score treats 4 matches as full), an active role cannot be left under 4 skills by archiving a skill, and the last active role cannot be archived | `validateRole`, `setSkillActive`, `setRoleActive` |
| Archived roles and skills still resolve, so profiles saved earlier keep their labels and fit. "Restore defaults" resets the store (audit-logged) | `findRole`, `findSkill` |
| Strings in English and Bangla | `i18n/p16.en.js`, `i18n/p16.bn.js` |

Notes:
- Designation choices come from the catalog's tech employer (`tech-swe`, `tech-ba`, `tech-qa`, `tech-ml`, `tech-net`). A new role that reuses a designation without its own interview bank falls back to the general interview questions.
- Existing users keep their saved `prep.level` and `fit` until they press "Edit profile"; changed mappings apply on the next save.
- Level thresholds and fit-score weights are still in `deriveProfile()` (not editable in the admin panel).

### Slice 7 (done): tech-only scope (scope 1.4)

| What | Where |
|---|---|
| BCS and bank sample questions retired: they are no longer served, listed or counted, but stay in the lookup so older results still open. General aptitude questions (math, English, mental ability) stay and are tagged tech | `data/questions.js` (`questions`, `retiredQuestions`, `bank`), `api/live.js` |
| Old catalog: BCS / bank employers and designations are retired from lists and onboarding; `findEmployer` / `findDesignation` still resolve them for older profiles, interviews and certificates | `data/catalog.js` (`employers`, `legacyEmployers`), `api/live.js` |
| Public samples page is now a tech-only list of sample questions (no track tabs); the landing demo question is a tech question | `pages/Public.jsx`, `pages/Landing.jsx` |
| `track.bcs` / `track.bank` labels removed; practice setup always uses the tech pool and no longer turns negative marking on by default | `i18n/en.js`, `i18n/bn.js`, `pages/McqSetup.jsx` |
| Admin: question editor, CSV import and catalog offer only the tech track; the interview bank shows Tech and Common groups; demo drafts, flags and users are tech-themed | `api/admin.js`, `pages/admin/*` |

Leftovers (deliberately kept): the BCS / bank interview question sets in `data/interviewBank.js` (older interviews may still point to them), the `bcs` / `bank` ids in `expectations`, and the demo rows in the admin interview-quality seed that mention bank roles. An admin store seeded before this update keeps its old rows; use the demo reset to see the tech-only seed. Accounts created earlier keep their saved `prep.track` but practice now ignores it.

### Slice 8 (done): analytics split by type, profile sharing consent, CV pre-fill (FR-8.3, FR-3.2, FR-6.1)

| Requirement | Where |
|---|---|
| Analytics: "Accuracy by question type" panel (MCQ / short / open), shown when the learner has practised more than one type. Written answers count as correct at 60/100 | `getAnalytics` (`byType`) in `api/part4.js`, `pages/Analytics.jsx` |
| Profile sharing consent: off by default, switch on the learner's Profile page (visible when in an organization). Only then does the organization's student detail show target role, level, role fit, skills and degrees; otherwise "Not shared". Scores follow the consent given at joining. No audio or video is ever shared | `user.shareProfile`, `profileView()` in `api/part4.js`, `pages/Profile.jsx`, `pages/OrgPortal.jsx` |
| CV pre-fill: optional upload on the first onboarding step. Read in the browser (.docx fully; PDF only if its text is uncompressed). Suggests degree, field, skills from the managed list and years of experience; fills only empty fields and the user reviews everything | `utils/cv.js`, `pages/Onboarding.jsx` |
| Strings (English + Bangla) | `i18n/p17.en.js`, `i18n/p17.bn.js` |

Notes: PDF text extraction is limited without a parser library; production should use a parser service. Org consent is stored per user, so leaving and rejoining keeps the choice. Demo students have no profile.

### Slice 9 (done): interview question selection by level (FR-4.4, FR-6.6)

| Requirement | Where |
|---|---|
| Interview bank questions can carry `level` (`fresher` / `junior` / `mid`; none = all levels). `buildQuestions` now takes the learner's level and `pickTechnical` chooses questions tagged for that level first, then untagged ones, and only borrows the nearest other level when the bank is short | `data/interviewBank.js`, `createInterview` in `api/part3.js` |
| Five new tech questions (OOP, indexes, Git conflicts, rate limiter, latency incident) tagged by level, so the choice is visible | `data/interviewBank.js` |
| Admin interview bank editor: "Experience level" selector on technical questions | `pages/admin/AdminInterviewBank.jsx` |

Notes: an admin interview-bank store saved before this update keeps its old three questions; delete the `vm_adm_iv` key in Local Storage to see the new ones. Common questions (intro, HR, salary and so on) stay the same for every level.

### Slice 10 (done): alignment check against requirements v1.1

The project was compared with the v1.1 requirements document. Differences found and fixed:

| Requirement | Problem | Fix |
|---|---|---|
| FR-5.9 Mistake Notebook | Low-scoring written answers were never saved (notebook was MCQ only) | Written answers under 60/100 now go to the notebook and show the expert reference; retry works for both types (`api/index.js`, `pages/MistakeNotebook.jsx`) |
| FR-5.1 sets by experience level | The `level` tag on questions did not affect which questions were served | `createMcqSession` leaves out questions tagged for another level when enough remain |
| FR-6.21 report feedback button | Only a 1-5 rating existed; nothing reached expert review | "Report an inaccurate evaluation" with a note on the report; it appears in Admin, AI interview quality as "Reported by user" with the note (`flagInterview` in `api/part3.js`) |
| FR-8.6 readiness adjusted for level | Readiness ignored the experience level | Junior -3, Mid -6 points (starting values to confirm) in `getAnalytics` |
| FR-6.19 / 6.4 recording retention | No retention information shown | Report states a 30-day maximum (the document's example default; to be confirmed) |
| Bug | `startSession` lost `status` and `createdAt` because a comment swallowed them | Fixed |

Strings: `i18n/p17.*.js`. Still deliberately not done: server-side enforcement of anything (see "Not in this repo"), and the retention period is text only because recordings live in memory in the demo.

### Still to align (suggested next slices)

1. ~~Use `prep.level` for difficulty and interview depth~~ (done in slice 2). Still open: interview question selection by level (needs level tags in `data/interviewBank.js`).
2. ~~Question types: add `type`, `rubric`, expert reference and experience level~~ (done in slice 3). Still open: serving short / open questions to learners (item 3).
3. ~~Short / open-ended answers in practice sessions, graded with the rubric engine (FR-5.5); result split by question type (FR-8.3)~~ (done in slice 4, except the analytics split: the Analytics page does not yet break accuracy down by question type).
4. ~~Expert contributors in the admin panel: onboarding, agreements, review assignments, attribution (4.12, 5.2)~~ (done in slice 5).
5. ~~Admin management of target roles, role-to-profile mappings and the skills list (4.12)~~ (done in slice 6).
6. ~~Narrow the tech-only scope~~ (done in slice 7, with the leftovers listed there).
7. ~~Profile visibility to organizations only with student consent (section 7, FR-3.2); CV upload pre-filling the profile (FR-6.1)~~ (done in slice 8).
8. ~~Interview question selection by level~~ (done in slice 9).
