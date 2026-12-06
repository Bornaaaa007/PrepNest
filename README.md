<div align="center">

# PrepNest

**AI mock interviews trained on real recruiter insight, built to help Bangladeshi tech graduates win the interview.**

[![Aethermind 2026](https://img.shields.io/badge/Aethermind-2026-e8344e)](https://aethermind.bracucc.org)
[![Category](https://img.shields.io/badge/Category-Edtech-0c3b2e)](#competition-entry)
[![SDG](https://img.shields.io/badge/UN%20SDG-4.4%20%C2%B7%208.5%20%C2%B7%208.6-26bde2)](#un-sdg-alignment)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
![React](https://img.shields.io/badge/React-18-61dafb)
![Vite](https://img.shields.io/badge/Vite-5-646cff)

*AI and Software for Social Good with a Sustainable Business Model*

**Team Neko Shinobi · Jagannath University**

</div>

---

## Table of Contents

1. [Competition Entry](#competition-entry)
2. [The Problem](#the-problem)
3. [Our Solution](#our-solution)
4. [Key Features](#key-features)
5. [UN SDG Alignment](#un-sdg-alignment)
6. [Market Research](#market-research)
7. [Business Model](#business-model)
8. [Architecture and Tech Stack](#architecture-and-tech-stack)
9. [Project Status and Build-Phase Roadmap](#project-status-and-build-phase-roadmap)
10. [Getting Started](#getting-started)
11. [Repository Structure](#repository-structure)
12. [AI Usage and Third-Party Tools](#ai-usage-and-third-party-tools)
13. [Team](#team)
14. [License](#license)

---

## Competition Entry

PrepNest is the entry of **Team Neko Shinobi** to **Aethermind 2026, the National Innovation Challenge**, hosted by the BRAC University Computer Club (BUCC).

| Item | Detail |
|---|---|
| Category | **2.6 Education (Edtech)** |
| Problem area | Gap between university study and real jobs |
| UN SDG targets | **4.4** (skills for employment), **8.5** (decent jobs), **8.6** (youth employment) |
| Round 1 deliverables | Pitch deck (Google Drive PDF), video pitch (YouTube), this public repository, deployed frontend mockup |

| Deliverable | Link |
|---|---|
| Video pitch (YouTube) | https://www.youtube.com/watch?v=DSSfJ_hC9s0 |
| Live frontend mockup | https://prep-nest-edu.vercel.app/ |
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

**User flow:** sign up, pick job, role, and language, take a mascot-led interview, receive an AI feedback card, and keep the record for later comparison. If the candidate uploads a CV, the interviewer draws questions from it.

PrepNest is deliberately **not a thin AI wrapper**. Scoring combines our own question bank, recruiter rubrics, and delivery signals (pace, posture, grammar) with the language model, instead of sending a bare prompt to an outside API.

It is cheaper than a coaching centre, available in **Bangla and English**, and focused on tech roles.

**Launch roles (build-phase target):** Developer, IT, Data Analyst, AI/ML, Product Manager.

---

## Key Features

### Core: AI mock interview

> **Round 1 scope:** this repository is a frontend prototype with demo data. It shows the screens and the core user flow, and the demo flows run in the browser. The capabilities below are the product we will build in the Dec 11 to 20 build phase; the backend, database, and AI scoring do not exist in this repository yet.

| Capability | Description |
|---|---|
| Interview setup | Choose job, role, and language; optional CV upload; device check and consent |
| Mascot interviewer | Spoken questions with subtitles, repeat, skip, pause, and follow-up questions |
| Speech input | Speech-to-text with a typed fallback (Bangla speech is tested first) |
| Delivery feedback | Pace, grammar, and camera-based posture awareness |
| AI feedback card | Overall score, answer-by-answer rubric result, delivery metrics, transcript, and saved records |
| Progress tracking | Score history across interviews so candidates can see their improvement |

### Supporting modules

| Module | Description |
|---|---|
| Profile and readiness | Education, experience, and skills produce an experience level (Fresher / Junior / Mid) and a role-fit result |
| Practice tests | MCQ and written questions with explanations, a Mistake Notebook, and analytics |
| Rewards | Daily streaks and coins that can be redeemed for free sessions, plus friend invites |
| Certificates | Printable practice certificates with a verification page |
| Organization portal | Seat plans, referral codes, and batch progress for coaching centres and universities; student details shown only with consent |
| Admin panel | Question bank, rubrics, roles and skills, pricing, payments, and audit log |

> The prototype also contains an IELTS practice module. It is outside the core interview product and is not part of the build-phase scope.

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

**Payments:** bKash, Nagad, and cards. The prototype also includes Rocket and bank transfer.

**Unit economics:** the AI cost of one interview is a small fraction of the 17,000 to 20,000+ BDT charged by coaching centres. Free usage is capped by quota, organization pools are consumed before personal quota, and expert-reviewed content is reused across all users, so cost per user stays low as the base grows.

> Prices shown in the prototype are indicative and will be finalized after user and institution interviews.

---

## Architecture and Tech Stack

Target architecture for the build phase:

```
 Web app (React, Bangla / English)
 mascot · camera · posture · subtitles · speech
              │
              ▼
 Backend ── auth · database · interview records · quota and gating
              │
              ▼
 AI scoring ── speech · pace · grammar · rubric-based answer scoring
              │
 Real question bank + recruiter rubrics
```

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite 5, React Router 6 |
| Styling | Plain CSS with design tokens |
| Internationalization | Custom lightweight i18n (English and Bangla) with a key-parity check script |
| Speech | Browser Web Speech API (recognition and synthesis) |
| Posture check | MediaPipe Tasks Vision pose model, run in the browser. It loads from a CDN when the camera is on, and the interview continues without it if it cannot load. |
| Rich content | KaTeX for math, code blocks in questions |
| Data layer (current) | Browser-only demo data: mock API functions backed by `localStorage`. No backend, no database, no server of our own. |
| Backend and AI (build phase) | Authentication, database, and a rubric-based AI scoring service, built during Dec 11 to 20 |

---

## Project Status and Build-Phase Roadmap

| Date | Milestone |
|---|---|
| Nov 25 | Repository created |
| Dec 5 | Round 1 submission: pitch deck, video, repository, frontend mockup |
| Dec 9 | Top 50 announced |
| Dec 11 to 20 | 10-day build phase (plan below) |
| Dec 21 | Demo Day and code freeze at 2:00 PM |

### 10-day build plan

| Days | Focus | Deliverables |
|---|---|---|
| 1 to 2 | Foundation | Authentication, database, setup form, question bank for 5 roles (30 to 40 questions each) |
| 3 to 5 | Interview | Mascot, camera, subtitles, speech-to-text. Bangla speech is tested first. |
| 6 to 8 | AI scoring | Rubric-based scoring, light tuning on scoped data, posture detection |
| 9 to 10 | Ship | Result card, free/paid gating, records, CV upload, testing, demo preparation |

### What this repository contains today

- A React frontend: screens, layouts, navigation, design tokens, and English and Bangla text (the two languages are kept in sync by a check script)
- A mock API in `src/api` that keeps demo data in the browser's `localStorage`. It makes no network requests and never analyses answers.
- Demo flows that run end to end in the browser: sign-up with a demo code, profile setup, MCQ practice with results and a Mistake Notebook, a mock interview room with typed or spoken answers and a report, IELTS practice, rewards, certificates, a simulated checkout, the organization portal, and the admin panel
- **Fixed demo scores.** Interview, written-answer, and IELTS results are fixed values, not computed from what the user says or writes. Multiple-choice answers are compared with the answer key.
- Two browser-side helpers: CV pre-fill reads a PDF or DOCX in the browser by simple text matching, and the optional posture check runs a third-party pose model in the browser.
- No backend, database, real authentication, payments, language model, or server of our own. All of these are built from scratch in the build phase.

---

## Getting Started

**Requirements:** Node.js 18 or newer and npm.

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # production build in dist/
npm run preview    # serve the production build locally
npm run check:i18n # verify English and Bangla keys match
```

### Using the mockup

Accounts and progress are saved in your browser only (`localStorage`), so they stay private to that browser and disappear if you clear site data.

| What | Value |
|---|---|
| Sign-up code (OTP) | `123456` |
| Organization referral codes | `DEMO100` (valid), `FULL001` (seats full), `OLD2020` (expired) |
| Free quota | 2 MCQ sessions and 1 mock interview |
| Demo admin | `admin@prepnest.test` / `admin123` |
| Demo content editor | `editor@prepnest.test` / `editor123` |
| Reset demo data | Clear the site's local storage in your browser's developer tools |

### Outside requests

The app calls no server of ours and no AI API. The browser makes only these outside requests:

- Google Fonts, for typography
- The MediaPipe pose model files, from `cdn.jsdelivr.net` and `storage.googleapis.com`, when an interview starts with the camera on
- Browser speech recognition, if a candidate speaks instead of typing. This is a browser feature, and Chrome may process the audio on its provider's servers.

### Deployment

The live mockup is hosted on Vercel. `vercel.json` (Vercel) and `public/_redirects` (Netlify) send every route to `index.html`, so refreshing or opening a deep link such as `/login` works.

---

## Repository Structure

```
├── public/                 Static assets, favicon, Netlify redirect file
├── scripts/                check-i18n.mjs
├── vercel.json             Route fallback for Vercel
└── src/
    ├── api/                Mock API on localStorage with fixed demo scores (replaced by a real backend in the build phase)
    ├── components/         UI kit, layouts, route guards, interview and posture components
    ├── context/            Auth context
    ├── data/               Catalog, role mapping, sample question banks
    ├── i18n/               English and Bangla strings
    ├── pages/              Learner and organization screens, plus admin/ for the admin panel
    ├── styles/             Design tokens and global styles
    └── utils/              CSV, Excel, CV text reading, similarity, posture, and rich-text helpers
```

**Conventions:** add every UI string to both the English and Bangla files and run `npm run check:i18n`; use the CSS variables in `styles/tokens.css`; use `<Field />` for form inputs; keep personal pages under `<RequireAuth role="personal">`.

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
| Browser Web Speech API | Speech recognition and synthesis |
| Google Fonts (Bricolage Grotesque, Hind Siliguri) | Typography |

### AI inside the product

The Round 1 mockup has no language model and no AI scoring: every score is a fixed demo value. The only machine-learning component is the pre-trained MediaPipe pose model listed above, which runs in the visitor's browser for the optional posture check; we did not train it. The build-phase scoring service will combine a language model with our own question bank, recruiter rubrics, and delivery metrics. Every external model or API used will be listed here when it is committed.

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