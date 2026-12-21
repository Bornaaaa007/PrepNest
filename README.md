<div align="center">

# PrepNest

**AI mock interviews trained on real recruiter insight, built to help Bangladeshi tech graduates win the interview.**

[![Aethermind 2026](https://img.shields.io/badge/Aethermind-2026-e8344e)](https://aethermind.bracucc.org)
[![Category](https://img.shields.io/badge/Category-Edtech-0c3b2e)](#competition-entry)
[![SDG](https://img.shields.io/badge/UN%20SDG-4.4%20%C2%B7%208.5%20%C2%B7%208.6-26bde2)](#un-sdg-alignment)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
![React](https://img.shields.io/badge/React-18-61dafb)
![Vite](https://img.shields.io/badge/Vite-5-646cff)
![FastAPI](https://img.shields.io/badge/FastAPI-backend-009688)

*AI and Software for Social Good with a Sustainable Business Model*

**Team Neko Shinobi · Jagannath University**

[Live app](https://prep-nest-edu.vercel.app/) · [Video pitch](https://www.youtube.com/watch?v=DSSfJ_hC9s0) · [How to demo](#how-to-demo)

</div>

---

## Table of Contents

1. [Competition Entry](#competition-entry)
2. [The Problem](#the-problem)
3. [Our Solution](#our-solution)
4. [Key Features](#key-features)
5. [How to Demo](#how-to-demo)
6. [Architecture and Tech Stack](#architecture-and-tech-stack)
7. [What Is Real and What Is Demo Data](#what-is-real-and-what-is-demo-data)
8. [Getting Started](#getting-started)
9. [Repository Structure](#repository-structure)
10. [UN SDG Alignment](#un-sdg-alignment)
11. [Market Research](#market-research)
12. [Business Model](#business-model)
13. [AI Usage and Third-Party Tools](#ai-usage-and-third-party-tools)
14. [Team](#team)
15. [License](#license)

---

## Competition Entry

PrepNest is the entry of **Team Neko Shinobi** to **Aethermind 2026, the National Innovation Challenge**, hosted by the BRAC University Computer Club (BUCC).

| Item | Detail |
|---|---|
| Category | **2.6 Education (Edtech)** |
| Problem area | Gap between university study and real jobs |
| UN SDG targets | **4.4** (skills for employment), **8.5** (decent jobs), **8.6** (youth employment) |

| Deliverable | Link |
|---|---|
| Video pitch (YouTube) | https://www.youtube.com/watch?v=DSSfJ_hC9s0 |
| Live app (Vercel) | https://prep-nest-edu.vercel.app/ |
| Repository | This repository |

---

## The Problem

Job seekers cannot prepare properly for interviews, and qualified graduates lose jobs at the interview stage.

- **Too costly.** Interview coaching costs about 17,000 to 20,000+ BDT, and most of it is for non-tech BCS preparation, where graduates turn when tech jobs are scarce.
- **No industry insight.** Candidates rarely hear what real recruiters ask or how they score answers.
- **No feedback on delivery.** Nobody tells candidates about their pace, posture, or grammar.
- **No tech focus.** Tech interview coaching barely exists in Bangladesh, and almost none of it is in Bangla.

---

## Our Solution

PrepNest is a web platform for **AI mock interviews built on a real question bank and recruiter-written scoring rubrics**.

**Job candidate flow:** sign up, pick a job, role and language, optionally add a CV and a GitHub username, take a mascot-led interview with spoken questions and live follow-ups, receive a feedback report, and keep the record to track improvement.

**Student flow:** sign up as a student, choose your courses, and take a **course viva** that examines you on the subjects you studied. The report shows your weak topics.

PrepNest is deliberately **not a thin AI wrapper**. Scoring combines our own question bank, recruiter-written keyword rubrics, delivery signals (pace, fillers, grammar, posture) and a language model, instead of sending a bare prompt to an outside API.

It is cheaper than a coaching centre, available in **Bangla and English**, and focused on tech roles.

**Role tracks:** Developer, IT, Data Analyst, AI/ML and Product Manager.

---

## Key Features

### AI mock interview (job candidates)

| Capability | Description |
|---|---|
| Interview setup | Choose job, role, level, language and length (10, 15 or 20 minutes); optional CV upload and GitHub username; device check and consent |
| Question mix | A fixed mix per session drawn from a **577-question bank** with recruiter-written answer keywords, plus questions generated from the candidate's own CV and GitHub projects, and occasional soft-skill and agentic-engineering questions |
| Mascot interviewer | Neural interviewer voice (English and Bangla), subtitles, repeat, skip and pause |
| Live follow-ups | In 15 and 20 minute interviews the interviewer can ask a follow-up question based on the answer just given (Gemini). It never blocks the interview: on a timeout or error the interview simply carries on. |
| Speech input | Speech-to-text with word timestamps (Whisper for English, BanglaASR for Bangla) through a separate speech service, with typed answers as a fallback |
| Scoring | Keyword rubric per question, plus LLM scoring (Gemini) for intro, CV, GitHub, soft-skill and follow-up answers. Falls back to keyword scoring when the model is unavailable. |
| Delivery feedback | Pace, filler words, grammar (LanguageTool) and camera-based posture awareness |
| Report | Overall score, per-question rubric result, stronger sample answer, delivery metrics, transcript and a history of past sessions with scores |
| Offline demo mode | A pre-recorded English interview with cached audio that runs without the backend, for bad Wi-Fi |

### Course viva (students)

| Capability | Description |
|---|---|
| Short onboarding | Degree and field, courses studied, preferred practice type |
| Course viva | A whole-course viva of 6, 8 or 10 questions spread across the course's topics, easy first, over **636 viva questions in 16 courses** (C, DBMS, Data Structures, OS, Software Engineering, Networks, OOP, Algorithms, Security, Graphics, Compilers, Microprocessors, Computer Architecture, Automata, Mobile Computing, System Programming) |
| Weak-topic report | The report groups results by topic and points out where to study next |

### Practice and growth

| Module | Description |
|---|---|
| Profile and readiness | Education, experience and skills produce an experience level (Fresher, Junior, Mid) and a role-fit result. CV upload pre-fills the profile. |
| MCQ practice | MCQ, short-answer and open questions with explanations and a **Mistake Notebook**. Math (KaTeX) and code blocks render inside questions. |
| PrepQuest | 93 curated LeetCode and Codeforces problems (Easy, Medium, Hard, plus SQL) filtered by role. Tick the ones you solved, track progress and get a "Practice next" recommendation on the results page. |
| Analytics | Score history and weak-area charts for MCQ and interviews, with the backend score shown in history |
| Rewards | Daily streaks (Bangladesh time, with one grace day), coins redeemable for free sessions, and friend invites that reward both sides |
| Certificates | Printable practice certificates with a public verification page (`/verify/:id`) |
| Pricing and billing | Session packs and a monthly plan, checkout with bKash, Nagad, Rocket, card or bank transfer, billing history, VAT invoices and refund requests |
| Notifications | In-app notification bell and inbox |

### Institutions and operations

| Module | Description |
|---|---|
| Organization portal | Seat plans, mid-plan top-ups, referral codes, optional two-factor login, batch progress and analytics for coaching centres and universities. Student details are shown only with consent. Students spend the organization allowance before personal quota. |
| Organization question sets | Upload your own MCQ or interview question set from CSV or Excel. Your keywords are used to score the answers. |
| Admin panel | Users and organizations, question bank with flagged-question review, interview question bank, content catalog, roles and skills, pricing and rules, payments and reports, interview quality review, expert contributors, referral codes, learner sessions, success metrics, staff accounts and an audit log. Admin and editor roles see different sections. |

---

## How to Demo

A full walkthrough takes about 10 to 12 minutes. The app has five logins and three kinds of people who never log in.

### Demo logins and codes

| What | Value |
|---|---|
| Live app | https://prep-nest-edu.vercel.app/ |
| Job candidate | Sign up at `/join`, choose **Personal**, and keep **Job candidate** selected |
| Student | Sign up at `/join`, choose **Personal**, and select **Student** (or open `/signup/personal?kind=student`) |
| Organization admin | Sign up at `/signup/organization` (optional two-factor login) |
| Platform admin | `admin@prepnest.test` / `admin123` |
| Content editor | `editor@prepnest.test` / `editor123` |
| Sign-up code (OTP) | `123456` |
| Organization referral codes | `DEMO100` (valid), `FULL001` (seats full), `OLD2020` (expired) |
| Simulated payments | A card or account number ending in `0000` is declined. Bank transfer stays "pending" until an admin confirms it. |
| Free quota | 2 MCQ sessions and 1 mock interview (admins can change it) |
| Offline demo | Add `?demo=1` to any page, or tick **Use the demo interview** on the interview setup page. `?demo=0` switches it off. |

### Before you go on stage

1. Use **one browser profile** for all roles and sign out and in between them. Accounts and progress are saved in the browser (`localStorage`), so the organization can only see students created in the same browser.
2. Open the live app and the backend `/health` URL once to **wake the backend**. The Render free plan sleeps, and the first request can take up to a minute.
3. Clear site data for a clean start, then pre-create one organization (apply `DEMO100`), one student and one candidate with a CV file ready (PDF or DOCX, under 5 MB).
4. Allow camera and microphone in Chrome (HTTPS is required). Bangla speech depends on the speech service, so keep typing as the fallback.
5. Check the English and Bangla toggle on the first screen you will show.
6. Keep `?demo=1` ready. It also switches on by itself if the network drops.

### The live flow

**Act 0: Visitor (1 min).** Landing page, flip Bangla and English, show `/samples` and `/pricing`.

**Act 1: Job candidate, the main story (4 min).**
1. `/join`, Personal, job candidate. Sign up with OTP `123456`.
2. Onboarding: job, role, level. Show the readiness result. Upload the CV to pre-fill.
3. Dashboard: quota, streak, coins.
4. MCQ practice at `/practice/setup`. Get one wrong on purpose, then open the Mistake Notebook at `/practice/mistakes`.
5. Mock interview at `/interview/setup`: pick Bangla, attach the CV and a GitHub username so questions come from the candidate's own projects, pass the device check and give consent. Answer two or three questions in the room (voice, subtitles, camera posture, a follow-up), then finish.
6. Report: overall score, per-question rubric result, stronger answer, pace and grammar, transcript.
7. PrepQuest at `/prepquest`: pick a problem by difficulty and role and tick one solved.
8. Quick tour: `/analytics`, `/rewards`, `/certificates` (open the public verify link) and `/notifications`.
9. Paywall to checkout: with the free quota used, go to `/pricing`, then `/checkout/:planId`. Pay by bKash, then show `/billing` with the invoice and a refund request. Show the `0000` decline once.

**Act 2: Student (2 min).**
1. Sign out, `/join`, Personal, and select Student. Show the shorter onboarding: degree and field, courses, practice type.
2. `/interview/setup` now offers a **course viva**. Run one question and show the weak-topic report.
3. The dashboard has no job-target line and `/profile` shows the student version.

**Act 3: Organization admin (2 min).**
1. Sign up at `/signup/organization` (or use the pre-made one) and land on `/org`.
2. Walk the tabs: Overview, Plan, Codes (create a referral code), Students (consent-based details), Analytics (weakest topics, top and bottom performers), Questions (upload an MCQ or interview set from CSV or Excel), Billing and Security (turn on 2FA).
3. One line: students spend the organization allowance before personal quota.

**Act 4: Platform admin and editor (2 min).**
1. Log in as `admin@prepnest.test`. Show `/admin` and the success metrics (score gain, offers, fresh-graduate share, tied to SDG 4.4, 8.5 and 8.6).
2. Tour Users, Orgs, Payments (confirm a pending bank transfer), Pricing and rules, Interview quality, Experts, Staff and Audit log.
3. Content: Questions, Flagged questions, Catalog, Roles and skills, Interview bank. Add or archive one item.
4. Log in as `editor@prepnest.test`. The menu shrinks to content pages, and opening `/admin/users` sends you back to Questions. This shows role-based access.

**Close (30 sec).** Back to the candidate dashboard: one platform, Bangla and English, from a free student to a coaching centre.

### Who can see what

| Feature | Visitor | Candidate | Student | Organization | Admin | Editor |
|---|:-:|:-:|:-:|:-:|:-:|:-:|
| Landing, pricing, samples, certificate check | ✓ | ✓ | ✓ | ✓ | | |
| Onboarding and readiness | | ✓ | short | | | |
| MCQ practice and Mistake Notebook | | ✓ | ✓ | | | |
| AI mock interview and report | | ✓ | | | | |
| Course viva | | | ✓ | | | |
| CV and GitHub driven questions | | ✓ | | | | |
| PrepQuest | | ✓ | ✓ | | | |
| Analytics, rewards, certificates | | ✓ | ✓ | | | |
| Checkout, billing, invoices, refunds | | ✓ | ✓ | ✓ | | |
| Notifications | | ✓ | ✓ | ✓ | | |
| Seats, codes, batch analytics, own question sets, 2FA | | | | ✓ | | |
| Users, orgs, payments, pricing, metrics, sessions, staff, audit | | | | | ✓ | |
| Question bank, flags, catalog, roles and skills, interview bank | | | | | ✓ | ✓ |
| Expert contributors | | | | | ✓ | |

### Demo-day checklist and fallbacks

- **Know which mode you are in.** CV parsing, GitHub questions, session scoring, the course viva and PrepQuest use the real backend only when `VITE_API_URL` and `VITE_USE_BACKEND_SESSION=true` are set in the deployment. Everything else runs on browser demo data. See [What Is Real and What Is Demo Data](#what-is-real-and-what-is-demo-data).
- **Scoring.** With the backend on and a Gemini key set, intro, CV, GitHub, soft-skill and follow-up answers are scored by the model and the rest by keyword rubrics. Without a key, everything falls back to keyword scoring. Say which one you are showing.
- **Gemini or speech timeouts.** Follow-ups are skipped on a timeout and the interview carries on. If the speech service is cold, type the answer, or use `?demo=1`.
- **Cold start.** Ping the backend `/health` and the speech service five minutes before.
- **Clearing site data** resets everything, including the admin demo data.
- Keep a second logged-in tab per role in case a session expires.

---

## Architecture and Tech Stack

```
 Web app (React, Bangla / English)                      Vercel
 mascot · camera · posture · subtitles · speech
              │
              ▼
 FastAPI backend ── CV and GitHub profile · question ranking · sessions ·    Render
              │      scoring · follow-ups · course viva · PrepQuest
              │
     ┌────────┼───────────────┬──────────────────┐
     ▼        ▼               ▼                  ▼
 Supabase   Gemini API   Speech service     LanguageTool
 (auth,     (follow-ups, (Whisper, BanglaASR, (grammar)
 sessions,   LLM scoring) Edge TTS on Modal)
 reports)
              │
 Question bank + recruiter keyword rubrics (CSV data in backend/app/data)
```

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite 5, React Router 6, deployed on Vercel |
| Styling | Plain CSS with design tokens |
| Internationalization | Custom lightweight i18n (English and Bangla) with a key-parity check script |
| Backend | FastAPI (Python 3.12) on Render, with 250+ pytest tests |
| Database and auth | Supabase (Postgres, Auth). SQL migrations are in `supabase/migrations/`. |
| Speech-to-text | faster-whisper (English) and BanglaASR converted to CTranslate2 (Bangla), served by `speech-service/` on Modal |
| Interviewer voice | Microsoft Edge neural TTS (`en-US-GuyNeural`, `bn-BD-NabanitaNeural`) with a per-question cache |
| LLM | Google Gemini for follow-up questions and answer scoring, with a model fallback list and a keyword-scoring fallback |
| Grammar | LanguageTool public API |
| Posture check | MediaPipe Tasks Vision pose model, run in the browser |
| Rich content | KaTeX for math, code blocks in questions |
| Offline | Service worker and a recorded demo interview (`public/demo/session.json`) |
| Rate limits | Per-IP and per-user limits and a daily interview quota on `POST /session/start` |

### Backend API at a glance

| Area | Endpoints |
|---|---|
| Meta | `GET /health` |
| Profile | `POST /profile/cv`, `POST /profile/github`, `POST /profile/merge` |
| Questions | `POST /questions/plan`, `POST /questions/followups`, `POST /interview-questions`, `POST /github/sync`, `GET /github/health` |
| Sessions | `POST /session/start`, `POST /session/{id}/answer`, `POST /session/{id}/finish`, `GET /reports/{id}` |
| Scoring | `POST /score` |
| Course viva | `GET /viva/courses`, `POST /viva/plan` (the viva runs through the session endpoints) |
| PrepQuest | `GET /prepquest/problems`, `GET` and `POST /prepquest/progress`, `GET /prepquest/recommend` |

The exact shapes live in `backend/app/schemas.py`, `docs/openapi.json` and the interactive Swagger UI at [prepnest-api-vbne.onrender.com/docs](https://prepnest-api-vbne.onrender.com/docs) (the free plan sleeps, so the first load can take a minute). See [`backend/README.md`](backend/README.md) and [`speech-service/README.md`](speech-service/README.md) for details.

---

## What Is Real and What Is Demo Data

PrepNest has two data layers, and it is worth being clear about which parts use which.

| Area | Where it runs |
|---|---|
| CV parsing, GitHub project questions, question ranking | Real backend (when `VITE_API_URL` is set) |
| Interview sessions, answer scoring, follow-ups, reports | Real backend when `VITE_USE_BACKEND_SESSION=true`; saved to Supabase when configured |
| Speech-to-text and interviewer voice | Real speech service when `STT_URL` is set on the backend; stub transcript otherwise |
| Course viva and PrepQuest | Real backend |
| Sign-up, profile, MCQ practice, analytics, rewards, certificates, notifications | Browser demo data (`localStorage`), with Supabase auth and report storage available when configured |
| Checkout, billing, invoices, refunds | Simulated. No real payment is taken. |
| Organization portal and admin panel | Browser demo data (`localStorage`) |
| Offline demo interview | Recorded session served from the browser, labelled as demo data |

The mock API in `src/api` is async and keeps stable function names, so moving a screen to a real endpoint means replacing the body of one function with a `fetch()` call.

---

## Getting Started

**Requirements:** Node.js 18 or newer and npm. The backend needs Python 3.12.

### Frontend

```bash
npm install
cp .env.example .env.local   # then edit; see the table below
npm run dev                  # http://localhost:5173
npm run build                # production build in dist/
npm run preview              # serve the production build locally
npm run check:i18n           # verify English and Bangla keys match
```

| Variable | Purpose |
|---|---|
| `VITE_API_URL` | Base URL of the FastAPI backend. Without it the app runs fully on browser demo data. |
| `VITE_USE_BACKEND_SESSION` | `true` sends interviews through the backend. Restart `npm run dev` after changing it. |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Optional. Real sign-up and stored reports. See `supabase/PHASE1_SETUP.md`. |

Open the browser console and filter by `session` to follow each backend call. Every call fails soft and falls back to the local flow.

### Backend

```bash
cd backend
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000
pytest
```

Open http://localhost:8000/docs to try every endpoint. The main settings in `backend/.env`:

| Variable | Purpose |
|---|---|
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Store sessions, answers and reports. Backend only; never commit. |
| `STT_URL`, `STT_TOKEN` | Address of the speech service. Empty keeps the stub transcript. |
| `GEMINI_API_KEY`, `GEMINI_API_KEY_SECONDARY`, `GEMINI_MODEL` | Follow-ups and LLM scoring. `GEMINI_MODEL` lists models tried in order. Without a key, follow-ups are skipped and keyword scoring is used. |
| `ALLOWED_ORIGINS` | Frontend origins allowed by CORS |
| `QUOTA_FREE_PER_DAY`, `QUOTA_PAID_PER_DAY`, `QUOTA_EXEMPT_USER_IDS` | Daily interview quota. `demo-user` is exempt by default. |

### Speech service

Runs on Modal and is deployed from the `speech-service/deploy_modal.ipynb` Colab notebook. Nothing needs to be installed on your own machine. See [`speech-service/README.md`](speech-service/README.md).

### Deployment

- **Frontend:** Vercel. `vercel.json` (and `public/_redirects` for Netlify) send every route to `index.html`, so deep links such as `/login` work after a refresh.
- **Backend:** Render, using the blueprint in `render.yaml` (rooted at `backend/`).
- **Database:** Supabase. Apply the files in `supabase/migrations/` in order. They are written to be safe to re-run.

### Outside requests

Besides our own backend, the browser makes these outside requests: Google Fonts for typography; the MediaPipe pose model files from `cdn.jsdelivr.net` and `storage.googleapis.com` when an interview starts with the camera on; and browser speech recognition if a candidate speaks instead of typing (Chrome may process that audio on its provider's servers).

---

## Repository Structure

```
├── index.html              App entry
├── vite.config.js          Vite config (dev server on port 5173)
├── vercel.json             Route fallback for Vercel
├── render.yaml             Render blueprint that deploys backend/
├── public/                 Favicon, Netlify redirects, recorded demo interview (public/demo/)
├── backend/                FastAPI service
│   ├── app/routers/        profile, questions, session, reports, score, followups, viva, prepquest, github
│   ├── app/services/       CV parser, GitHub analysis, ranking, scoring, judge (Gemini), follow-ups, speech, TTS, viva, PrepQuest
│   ├── app/data/           Question bank, answer keywords, course viva questions, PrepQuest problems, Bangla term aliases
│   └── tests/              pytest suite
├── speech-service/         Whisper / BanglaASR speech-to-text and Edge TTS, deployed on Modal
├── supabase/migrations/    SQL for accounts, sessions, reports, PrepQuest progress, wallet and payments
├── docs/openapi.json       Exported API schema
├── notebooks/              Speech-to-text test notebook
├── scripts/                check-i18n.mjs (English and Bangla key parity and hard-coded text check), service-worker template
├── checklist.md            End-to-end test checklist
├── prepquest.md            PrepQuest API contract
└── src/
    ├── main.jsx, App.jsx   Entry point and route table (guards for personal, organization and admin areas)
    ├── api/                Backend clients (sessions, scoring, viva, PrepQuest, demo mode) and the localStorage mock API
    │                       (auth, payments, organizations, coins, analytics, admin, certificates, invites, quota, experts)
    ├── components/         UI kit, layouts, route guards, charts, rich text, device check, posture and 2FA components
    ├── context/            Auth context
    ├── data/               Catalog, roles and skills, question types, sample MCQ bank, interview question bank
    ├── i18n/               English and Bangla strings, split into numbered part files per feature
    ├── pages/              Learner and organization screens, plus admin/ for the admin panel
    ├── styles/             Design tokens and global styles
    └── utils/              CSV, Excel, CV text reading, similarity, posture, mixing and rich-text helpers
```

**Conventions:** add every UI string to both the English and Bangla files and run `npm run check:i18n`; use the CSS variables in `styles/tokens.css`; use `<Field />` for form inputs; keep personal pages under `<RequireAuth role="personal">`; change an API shape only through a pull request.

---

## UN SDG Alignment

| Target | How PrepNest contributes | Indicator we track |
|---|---|---|
| **4.4** Relevant skills for employment | Role-specific interview practice with feedback on answers and delivery | Interview score gain between first and latest session |
| **8.5** Full and productive employment, decent work | Better interview performance for qualified graduates who currently lose offers | Job offers reported by users |
| **8.6** Reduce the share of youth not in employment, education, or training | Affordable access for fresh graduates, including those outside major cities | Share of free and pack users who are fresh graduates |

We track **score gains and job offers** as our core impact measures.

---

## Market Research

| Area | Finding |
|---|---|
| Who we talked to | Recruiters from several companies and 20 job seekers, surveyed anonymously for academic purposes |
| What job seekers need | Affordable practice, delivery feedback, real recruiter questions, and tech-role preparation |
| Users | Fresh graduates and junior tech job seekers |
| Stakeholders | Coaching centres, recruiters, and universities |
| Market size (team estimate) | 12,000 to 20,000 CSE/IT graduates per year; about 8,000 to 13,000 tech job seekers; only about 5,000 entry-level tech jobs per year |
| Competitors | Coaching centres, YouTube, and AI chatbots. None combine Bangla, a tech focus, and recruiter-backed rubrics. |

---

## Business Model

Two customer groups pay: **job seekers** and **coaching centres / institutions**.

| Segment | How they pay |
|---|---|
| **Free users** | 2 practice sessions and 1 interview. Correctness feedback is always shown; pace, posture, and grammar feedback is included once per five interviews. |
| **Paid users** | Session packs or a monthly plan: full feedback every time, plus analytics |
| **Coaching centres and institutions** | Seat plans that replace human mock interviewers, with per-seat and per-session top-ups |
| **Growth** | Daily-login and streak coins redeemable for sessions; referral codes for organizations and friend invites |

**Indicative prices** (editable from the admin panel):

| Plan | Includes | Price (BDT) |
|---|---|---|
| Starter pack | 5 MCQ sessions, 1 interview | 100 |
| Prep pack | 15 MCQ sessions, 3 interviews | 250 |
| Monthly plan | 40 MCQ sessions, 8 interviews (30 days) | 500 |
| Batch 50 (organization) | 50 seats, 90 days | 15,000 |
| Center 100 (organization) | 100 seats, 90 days | 28,000 |
| Campus 250 (organization) | 250 seats, 180 days | 60,000 |

Organization top-ups: 250 per extra seat, 40 per extra interview, 12 per extra MCQ session. Invoices use a placeholder 15% VAT rate that must be confirmed with an accountant.

**Payments:** bKash, Nagad, and cards. The app also simulates Rocket and bank transfer.

**Unit economics:** the AI cost of one interview is a small fraction of the 17,000 to 20,000+ BDT charged by coaching centres. Free usage is capped by quota, organization pools are consumed before personal quota, and expert-reviewed content is reused across all users, so cost per user stays low as the base grows.

> Prices are indicative and will be finalized after user and institution interviews.

---

## AI Usage and Third-Party Tools

In line with the Aethermind 2026 disclosure rules (Section 7.2):

### AI tools used to create this project

| Purpose | Tool |
|---|---|
| Source code assistance | **Claude** (Anthropic) |
| Pitch deck / presentation | **Claude** (Anthropic) |
| Video pitch | **Google Flow** (Google). The video is AI-generated and is labeled as such. |

All AI-assisted output was reviewed, tested, and edited by the team.

### Open-source libraries and external services

| Name | Use |
|---|---|
| React, React DOM, React Router | Application framework and routing |
| Vite and `@vitejs/plugin-react` | Build tooling |
| KaTeX | Math rendering in questions |
| MediaPipe Tasks Vision (`@mediapipe/tasks-vision`) | Pre-trained pose model for the in-browser posture check |
| Supabase | Authentication and database |
| FastAPI | Backend framework |
| faster-whisper, BanglaASR | Speech-to-text for English and Bangla |
| Microsoft Edge neural TTS (`edge-tts`) | Interviewer voice |
| LanguageTool | Grammar checking |
| Modal, Render, Vercel | Hosting for the speech service, backend and frontend |
| Browser Web Speech API | Speech recognition and synthesis fallback |
| Google Fonts (Bricolage Grotesque, Hind Siliguri) | Typography |

### AI inside the product

| Component | What it does | Who built it |
|---|---|---|
| Google Gemini (language model) | Writes live follow-up questions and scores intro, CV, GitHub, soft-skill and follow-up answers against a rubric | Google; used through its API |
| Whisper (faster-whisper) and BanglaASR | Turn spoken answers into text with word timestamps | OpenAI Whisper and the BanglaASR authors; we did not train them |
| Edge neural TTS | Speaks the questions | Microsoft |
| MediaPipe pose model | Posture check in the visitor's browser | Google; we did not train it |
| Keyword rubrics | Score the other answers against recruiter-written keyword groups | Our own question bank and rubrics |

Scoring does not depend on the model alone: every question carries recruiter-written keywords, and scoring falls back to them when Gemini is unavailable.

---

## Team

**Team Neko Shinobi**, Jagannath University

- Shamima Akther Borna
- Umma Hafsa Kashfi
- Lamiya Rahman Khan
- Tasnia Rysa

---

## License

This project is released under the [MIT License](LICENSE). Teams keep ownership of their product and code; by participating, we allow BUCC and event sponsors to use the team name, product summary, photos, and videos for event promotion, as stated in the Aethermind 2026 rulebook.

---

<div align="center">

Built for **Aethermind 2026, the National Innovation Challenge**, hosted by BRAC University Computer Club.

</div>
