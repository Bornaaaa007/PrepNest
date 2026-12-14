// Mock API for Part 3: readiness check, AI mock interview, coins and streaks.
// Same rule as the other api files: keep function names, swap bodies for fetch() calls later.
// NOTE: Round 1 prototype. Interview scores are fixed demo values; there is no answer analysis in this build.
import { updateUser } from './index';
import { available, spend } from './quota';
import { settleInvite } from './invites';
import { basics, levelFor } from '../data/basics';
import { INTERVIEW_PLAN, bankRequestCount, buildQuestions, common, plannedTotal, verifyPlan } from '../data/interviewBank';
import { isCloudId } from '../lib/supabase';

import { backendRole, candidateSkills, fetchBankQuestions, rememberAsked, toAppQuestion } from './interviewQuestions';

import * as cloud from './cloud';
//import { withBankQuestions } from './interviewQuestions';
import { startBackendSession } from './backendSession';
import { demoDecision, demoSessionParts } from './demoMode';
import { fetchKeywordScores } from './scoring';

const delay = (ms = 250) => new Promise((r) => setTimeout(r, ms));

// ---- GitHub project questions (backend: src/backend/server.py).
// Any failure returns [] so the interview still starts.
const GITHUB_API = import.meta.env.VITE_GITHUB_API_URL;

// One request per GitHub link + role at a time. The onboarding prewarm and the interview start share it,
// so clicking next/skip repeatedly never starts a second generation.
const githubInflight = new Map();

function fetchGithubQuestions(prep, count, timeoutMs) {
  if (!GITHUB_API || !prep?.github) return Promise.resolve([]);

  const key = `${prep.github}|${prep.designation || ''}|${prep.level || 'fresher'}|${count}`;
  let request = githubInflight.get(key);

  if (!request) {
    request = requestGithubQuestions(prep, count, timeoutMs).finally(() => githubInflight.delete(key));
    githubInflight.set(key, request);
  }

  return request;
}

// Waits for the shared request, but never longer than ms. The request itself keeps running in the background.
const waitAtMost = (promise, ms) => Promise.race([promise, new Promise((r) => setTimeout(() => r([]), ms))]);

async function requestGithubQuestions(prep, count, timeoutMs) {
  console.log('[github] API =', GITHUB_API, '| link =', prep?.github);

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);

  try {
    const res = await fetch(`${GITHUB_API.replace(/\/$/, '')}/interview-questions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: ctrl.signal,
      body: JSON.stringify({
        profile: prep.github,
        role: prep.designation || '',
        level: prep.level || 'fresher',
        count,
      }),
    });

    console.log('[github] status', res.status);

    if (!res.ok) {
      console.log('[github] body', await res.text());
      return [];
    }

    const data = await res.json();
    console.log('[github] questions', data.questions);
    return data.questions || [];
  } catch (e) {
    console.log('[github] failed', e);
    return [];
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Extracts a GitHub username from either:
 * - a username
 * - @username
 * - https://github.com/username
 */
function getGithubUsername(value) {
  if (!value?.trim()) return null;

  const input = value.trim();

  try {
    const url = new URL(
      input.startsWith('http') ? input : `https://${input}`
    );

    if (url.hostname.replace(/^www\./, '') === 'github.com') {
      return url.pathname.split('/').filter(Boolean)[0] || null;
    }
  } catch {
    // Treat it as a plain username below.
  }

  return input.replace(/^@/, '').replace(/\/$/, '');
}

/**
 * Analyses the candidate's GitHub profile using POST /profile/github.
 * Returns the GitHub profile analysis or null if the request fails.
 */
async function fetchGithubProfile(githubLink) {
  const username = getGithubUsername(githubLink);

  if (!username) {
    console.log('[github profile] No GitHub username provided.');
    return null;
  }

  const api = import.meta.env.VITE_API_URL;

  if (!api) {
    console.log('[github profile] SKIPPED: VITE_API_URL is not set.');
    return null;
  }

  try {
    const res = await fetch(
      `${api.replace(/\/$/, '')}/profile/github`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ username }),
        signal: AbortSignal.timeout(40000),
      }
    );

    console.log('[github profile] status', res.status);

    if (!res.ok) {
      console.log('[github profile] failed:', await res.text());
      return null;
    }

    const data = await res.json();

    console.log('[github profile] analysis received:', data);

    return data;
  } catch (e) {
    console.log('[github profile] request failed:', e);
    return null;
  }
}

/** Call after the profile is saved: sends the GitHub link to the backend so it ingests the repos now and the interview start is fast. */
export function prewarmGithub(prep) {
  fetchGithubQuestions(prep, 1, 120000);
}

const read = (k, f) => {
  try {
    return JSON.parse(localStorage.getItem(k)) ?? f;
  } catch {
    return f;
  }
};

const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const uid = (p) => `${p}_${Math.random().toString(36).slice(2, 9)}`;
const fail = (code, message) => Object.assign(new Error(message), { code });
const clamp = (n, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, n));

// =====================================================================
// 1. Cross-field readiness check (FR-4.2 to FR-4.4)
// =====================================================================
export function gradeBasics(domain, answers) {
  const qs = basics[domain];
  const correct = qs.filter((q) => answers[q.id] === q.answer).length;
  const ratio = correct / qs.length;
  const weakTopics = qs
    .filter((q) => answers[q.id] !== q.answer)
    .map((q) => q.topic);

  return {
    domain,
    correct,
    total: qs.length,
    level: levelFor(ratio),
    weakTopics,
    at: Date.now(),
  };
}

// =====================================================================
// 2. AI mock interview
// =====================================================================
export const FILLERS_EN = [
  'um', 'uh', 'umm', 'uhh', 'er', 'like',
  'you know', 'basically', 'actually', 'i mean', 'sort of', 'kind of',
];

export const FILLERS_BN = ['মানে', 'ইয়ে', 'আসলে', 'এই যে', 'ধরেন'];

const GRAMMAR_RULES = [
  [/\bi am agree\b/i, 'am_agree'],
  [/\bdiscuss about\b/i, 'discuss_about'],
  [/\bmore better\b/i, 'more_better'],
  [/\bi have done my (graduation|bba|mba)\b/i, 'done_graduation'],
  [/\b(he|she|it) (have|do|go)\b/i, 'subject_verb'],
  [/\bi (is|are)\b/i, 'i_is'],
  [/\bmyself\s+[A-Z][a-z]+/, 'myself_name'],
  [/(^|[.!?]\s+)i\s/, 'lower_i'],
];

/** Parses a CV the demo way: derive editable fields from the user's profile. Real build: upload + parser service (FR-6.1). */
export async function parseCv(file, user, majorLabel) {
  // Sends the file to the backend. If that fails, the fields stay empty for the user to fill in.
  const out = {
    fileName: file.name,
    education: majorLabel || '',
    skills: '',
    projects: '',
    gapYears: 0,
    experience: '',
  };

  const api = import.meta.env.VITE_API_URL;

  if (!api) {
    console.log('[cv] SKIPPED: VITE_API_URL is not set');
    return out;
  }

  console.log('[cv] POST /profile/cv ->', file.name);

  try {
    const form = new FormData();
    form.append('file', file);

    const res = await fetch(
      `${api.replace(/\/$/, '')}/profile/cv`,
      {
        method: 'POST',
        body: form,
        signal: AbortSignal.timeout(20000),
      }
    );

    console.log('[cv] status', res.status);

    if (!res.ok) return out;

    const data = await res.json();

    console.log('[cv] OK', data);

    return {
      ...out,
      skills: data.skills.map((s) => s.name).join(', '),
      projects: data.projects.map((p) => p.name).join(', '),
      projectDetails: data.projects,
    };
  } catch (e) {
    console.log('[cv] FAILED', e);
    return out;
  }
}

async function fetchFollowups(user, cv, bank, gh, minutes) {
  const api = import.meta.env.VITE_API_URL;
  const role = backendRole(user.prep);
  if (!api || !role) return [];

  const names = (cv?.projects || '').split(/[,;\n]/).map((s) => s.trim()).filter(Boolean);
  const projects = [
    ...names.map((name) => cv.projectDetails?.find((p) => p.name === name) || { name }),
    ...(gh?.repos || []).map((r) => ({ name: r.name, summary: r.description || '', tech: r.language ? [r.language] : [] })),
  ].slice(0, 12);

  try {
    const res = await fetch(`${api.replace(/\/$/, '')}/questions/followups`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(20000),
      body: JSON.stringify({
        role,
        level: user.prep?.level || 'fresher',
        projects,
        skills: candidateSkills(user.prep, cv).slice(0, 60),
        bank_questions: bank.slice(0, 3).map((q) => q.en),
        count: minutes === 20 ? 3 : 2,
      }),
    });
    if (!res.ok) return [];
    const data = await res.json();
    return data.questions.map((q, i) => ({
      id: `fu_${i}`,
      kind: 'followup',
      en: q.question_en,
      bn: q.question_bn || q.question_en,
      model: { en: q.model_en || '', bn: q.model_bn || '' },
      keys: { en: [], bn: [] },
    }));
  } catch (e) {
    console.log('[followups] failed', e);
    return [];
  }
}

export async function createInterview(
  user,
  { lang, subtitles, minutes, audioOnly, cv, allowRecording }
) {
  await delay(300);

  if (available(user, 'interview') <= 0) {
    throw fail('quota', 'No mock interviews left.');
  }

  const track = user.prep?.track || 'tech';

  // Offline demo mode (src/api/demoMode.js): no network at all, one recorded interview and its cached audio.
  const demo = await demoDecision();
  if (demo) {
    let parts;
    try { parts = await demoSessionParts(demo.reason); }
    catch (e) { throw fail('demo', 'The demo interview is not available on this device yet. Open PrepNest once with internet, then try again.'); }
    return commitSession(user, {
      id: uid('i'),
      backendId: parts.sessionId,
      demo: true,
      userId: user.id,
      lang: parts.lang, // the recording is English
      subtitles: true,
      minutes,
      audioOnly: !!audioOnly,
      allowRecording: !!allowRecording,
      cv: null,
      track,
      designation: user.prep?.designation,
      employer: user.prep?.employer,
      level: user.prep?.level || 'fresher',
      questions: parts.questions,
      voice: parts.voice,
      answers: [],
      alerts: [],
      index: 0,
      followupsUsed: 0,
      elapsed: 0,
      status: 'active',
      createdAt: Date.now(),
    });
  }

  console.log(
    '[interview] building list | minutes =',
    minutes,
    '| plan =',
    INTERVIEW_PLAN[minutes],
    '| planned total =',
    plannedTotal(minutes)
  );

  // Fetch GitHub project questions, GitHub profile analysis,
  // and bank questions in parallel.
  const [github, bankQuestions, githubProfile] = await Promise.all([
   waitAtMost(fetchGithubQuestions(user.prep, 1, 120000), 60000),
    fetchBankQuestions(user.prep, cv, bankRequestCount(minutes)),
    fetchGithubProfile(user.prep?.github),
  ]);

  // Save the GitHub analysis under this candidate's profile.
  // The existing GitHub URL in user.prep.github remains unchanged.
  if (githubProfile) {
    await updateUser(user.id, {
      prep: {
        ...user.prep,
        githubProfile,
      },
    });
  }

  const followups = await fetchFollowups(user, cv, bankQuestions, githubProfile, minutes);

  const questions = buildQuestions({
    followups,
    track,
    cv,
    level: user.prep?.level,
    minutes,
    github,
    bankQuestions,
  });

  console.log(
    '[interview] questions:',
    questions.map((q) => `${q.id} (${q.kind})`)
  );

  console.log(
    '[cv] given to the interview:',
    cv
      ? {
          file: cv.fileName,
          projects: cv.projects,
          skills: cv.skills,
          gapYears: cv.gapYears,
        }
      : 'NOTHING (no CV)'
  );

  verifyPlan(minutes, questions, {
    cv,
    githubLink: user.prep?.github,
  });

  rememberAsked(questions);

  // Combine CV/profile skills with skills extracted from GitHub.
  // GithubProfile.skills contains objects shaped like:
  // { name, confidence, sources }.
  const allSkills = [
    ...new Set([
      ...candidateSkills(user.prep, cv),
      ...(githubProfile?.skills || []).map((skill) => skill.name),
    ]),
  ];

  // The backend stores this exact list and serves it back one question at a time (steps 6 and 7).
  const backend = await startBackendSession(user, {
    lang,
    audioOnly,
    subtitles,
    minutes,
    questions,
    skills: allSkills,
  });

  const session = {
    id: uid('i'),
    backendId: backend?.session_id || null,
    userId: user.id,
    lang,
    subtitles,
    minutes,
    audioOnly: !!audioOnly,
    allowRecording: !!allowRecording,
    cv: cv || null,
    track,
    designation: user.prep?.designation,
    employer: user.prep?.employer,
    level: user.prep?.level || 'fresher',
    questions,
    answers: [],
    alerts: [],
    index: 0,
    followupsUsed: 0,
    elapsed: 0,
    status: 'active',
    createdAt: Date.now(),
  };

  return commitSession(user, session);
}

/** Spends one interview from the user's balance (organization allowance first) and saves the session on this device. */
async function commitSession(user, session) {
  const charge = spend(user, 'interview');
  session.funding = charge.source;

  write(`vm_interview_${session.id}`, session);

  const updated = await updateUser(user.id, charge.patch);

  return { session, user: updated };
}

export async function getInterview(id) {
  return read(`vm_interview_${id}`, null);
}

export async function saveInterview(s) {
  if (read(`vm_interview_${s.id}`, null)?.status !== 'void') {
    write(`vm_interview_${s.id}`, s);
  }
}

// Interview depth by experience level: more experienced candidates get more follow-ups and are expected to say more.
// Numbers are a starting assumption to confirm with expert contributors.
export const DEPTH = {
  fresher: { maxFollowups: 2, minWords: 15 },
  junior: { maxFollowups: 2, minWords: 20 },
  mid: { maxFollowups: 3, minWords: 25 },
};

/** FR-6.7: decides if a short answer should get a follow-up question. Limit and length depend on the level (FR-4.4). */
export function needsFollowUp(session, text) {
  const words = countWords(text);
  const last = session.questions[session.index];
  const d = DEPTH[session.level] || DEPTH.fresher;

  return (
    session.followupsUsed < d.maxFollowups &&
    words > 0 &&
    words < d.minWords &&
    ['tech', 'cv', 'situational', 'github'].includes(last.kind)
  );
}

export const followUpQuestion = () => ({
  ...common.followup,
  id: `fu_${Math.random().toString(36).slice(2, 6)}`,
});

const countWords = (s) => (s.trim() ? s.trim().split(/\s+/).length : 0);
const norm = (s) => s.toLowerCase();

export function scoreAnswer(q, text) {
  // No made-up numbers: real scores come from the backend (see finishInterview).
  if (!countWords(text)) {
    return { overall: 0, verdict: 'skipped', hints: ['skipped'] };
  }

  return { overall: null, verdict: 'unscored', hints: [] };
}

function analyseDelivery(session, answers) {
  const all = answers.map((a) => a.text).join(' ');
  const words = countWords(all);
  const speakSecs = answers.reduce((a, x) => a + (x.speakSec || 0), 0);

  let wpm =
    speakSecs > 3 && words > 3
      ? Math.round(words / (speakSecs / 60))
      : null;

  if (wpm > 300) wpm = null;

  const t = ` ${norm(all)} `;
  const list = session.lang === 'bn' ? FILLERS_BN : FILLERS_EN;

  const fillers = list.reduce(
    (n, f) =>
      n +
      (
        t.match(
          new RegExp(`(?<![\\p{L}])${f}(?![\\p{L}])`, 'gu')
        ) || []
      ).length,
    0
  );

  const toks = norm(all)
    .replace(/[^\p{L}\s']/gu, '')
    .split(/\s+/)
    .filter(Boolean);

  let repeats = 0;

  for (let i = 1; i < toks.length; i++) {
    if (toks[i] === toks[i - 1] && toks[i].length > 1) repeats++;
  }

  const pauses = answers.filter((a) => (a.delaySec || 0) > 6).length;
  const alerts = session.alerts.length;

  // Posture is scored only if the detector really ran (postureOk) or the demo buttons raised alerts.
  // Otherwise "not measured", never a fake 100%.
  const cam =
    session.camera && session.camera.seconds >= 15
      ? session.camera
      : null;

  const posture = session.audioOnly
    ? null
    : cam
      ? clamp(
          Math.round(
            cam.postureGoodPct +
            cam.postureNormalPct * 0.7 -
            (cam.alerts?.length || 0) * 3
          ),
          20,
          100
        )
      : !(session.postureOk || alerts > 0)
        ? null
        : clamp(100 - alerts * 8, 30, 100);

  let pace = null;

  if (wpm) pace = wpm < 90 ? 'slow' : wpm > 180 ? 'fast' : 'good';

  // Round 1 prototype: fixed demo values instead of grammar analysis
  const grammar = session.lang === 'en' && words > 10 ? 78 : null;
  const fluency = session.lang === 'en' && words > 10 ? 74 : null;
  const issues = [];

  return {
    words,
    wpm,
    pace,
    fillers,
    repeats,
    pauses,
    alerts,
    posture,
    camera: cam,
    grammar,
    fluency,
    issues,
    speakSecs: Math.round(speakSecs),
  };
}

export async function finishInterview(session) {
  await delay(900);

  const graded = session.demo ? null : await fetchKeywordScores(session.answers);

  const answers = session.answers.map((a) => {
    const q =
      session.questions.find((x) => x.id === a.qid) || a.question;

    let s = scoreAnswer(q, a.text || '', session.lang);

    if (s.verdict !== 'skipped') {
      s = graded?.[a.qid] || s;
    }

    return { ...a, question: q, scores: s };
  });

  const scored = answers.filter(
    (a) => !['skipped', 'unscored'].includes(a.scores.verdict)
  );

  const skipped = answers.filter(
    (a) => a.scores.verdict === 'skipped'
  ).length;

  const techs = answers.filter(
    (a) => a.question.kind === 'tech'
  );

  let avg = scored.length
    ? scored.reduce((n, a) => n + a.scores.overall, 0) / scored.length
    : 0;

  const delivery = analyseDelivery(session, answers);
  const paceScore = delivery.pace === 'good'
    ? 100
    : delivery.pace
      ? 65
      : 80;

  const extra = delivery.posture ?? delivery.fluency ?? 80;

  if (!scored.length && skipped < answers.length) {
    avg = extra;
  }

  const skippedPenalty = answers.length
    ? skipped / answers.length
    : 0;

  const overall = clamp(
    Math.round(
      (avg * 0.7 + paceScore * 0.1 + extra * 0.2) *
      (1 - skippedPenalty * 0.5)
    )
  );

  const report = {
    id: session.id,
    userId: session.userId,
    createdAt: session.createdAt,
    finishedAt: Date.now(),
    lang: session.lang,
    minutes: session.minutes,
    track: session.track,
    designation: session.designation,
    employer: session.employer,
    audioOnly: session.audioOnly,
    overall,
    answers,
    delivery,
    tech: {
      total: techs.length,
      correct: techs.filter(
        (a) => a.scores.verdict === 'correct'
      ).length,
      acceptable: techs.filter(
        (a) => a.scores.verdict === 'acceptable'
      ).length,
    },
    rating: null,
    recording: !!session.allowRecording,
  };

  if (isCloudId(session.userId)) {
    // If the network drops right at the end, keep the report on this device and retry later:
    // never lose a finished interview.
    try {
      await cloud.saveReport(report);
    } catch {
      write(
        pendKey(session.userId),
        [report, ...read(pendKey(session.userId), [])]
      );
    }
  } else {
    const key = `vm_interviews_${session.userId}`;
    write(key, [report, ...read(key, [])]);
  }

  write(
    `vm_interview_${session.id}`,
    { ...session, status: 'done' }
  );

  return report;
}

const pendKey = (userId) => `vm_pending_reports_${userId}`;

async function flushPending(userId) {
  const left = [];

  for (const r of read(pendKey(userId), [])) {
    try {
      await cloud.saveReport(r);
    } catch {
      left.push(r);
    }
  }

  write(pendKey(userId), left);
  return left;
}

export async function listInterviews(userId) {
  if (isCloudId(userId)) {
    const pending = await flushPending(userId);
    const saved = await cloud.listReports(userId);
    const seen = new Set(saved.map((r) => r.id));

    return [
      ...pending.filter((r) => !seen.has(r.id)),
      ...saved,
    ];
  }

  return read(`vm_interviews_${userId}`, []);
}

export async function getInterviewReport(userId, id) {
  if (isCloudId(userId)) {
    return (
      (await cloud.getReport(userId, id)) ||
      read(pendKey(userId), []).find((r) => r.id === id) ||
      null
    );
  }

  return read(`vm_interviews_${userId}`, [])
    .find((r) => r.id === id) || null;
}

export async function rateInterview(userId, id, rating) {
  if (isCloudId(userId)) {
    return cloud.rateReport(userId, id, rating);
  }

  const key = `vm_interviews_${userId}`;

  write(
    key,
    read(key, []).map((r) =>
      r.id === id ? { ...r, rating } : r
    )
  );
}

/** FR-6.21: the user says the AI evaluation is inaccurate; it appears in the admin interview quality queue for expert review. */
export async function flagInterview(userId, id, note) {
  if (isCloudId(userId)) {
    return cloud.flagReport(userId, id, note);
  }

  const key = `vm_interviews_${userId}`;

  write(
    key,
    read(key, []).map((r) =>
      r.id === id
        ? {
            ...r,
            flag: {
              note: String(note).trim().slice(0, 500),
              at: Date.now(),
            },
          }
        : r
    )
  );
}

export async function deleteInterview(userId, id) {
  if (isCloudId(userId)) {
    return cloud.deleteReport(userId, id);
  }

  const key = `vm_interviews_${userId}`;

  write(
    key,
    read(key, []).filter((r) => r.id !== id)
  );
}

// In-memory only: the demo cannot store video in localStorage.
// Real build: encrypted object storage with a retention period (FR-6.18).
export const recordings = new Map();

// =====================================================================
// 3. Coins and daily streak (section 4.9). Rules below are what an admin would configure.
// =====================================================================
export const COIN_RULES = {
  baseDaily: 5,
  streakBonusPerDay: 1,
  maxDaily: 15,
  graceDays: 1,
  streakGoal: 30,
  profile: 20,
  mcqSession: 10,
  interviewSession: 25,
  invite: 50,
  invited: 20,
  redeemMcq: 100,
  redeemInterview: 250,
};

// Streaks are counted by Bangladesh time (UTC+6). The demo clock offset lets you test multi-day streaks.
const offsetDays = () =>
  Number(localStorage.getItem('vm_clock_days') || 0);

export const dayKey = (shift = 0) =>
  new Date(
    Date.now() +
    (offsetDays() + shift) * 864e5 +
    6 * 36e5
  ).toISOString().slice(0, 10);

const dayDiff = (a, b) =>
  Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

export function advanceDemoDay() {
  localStorage.setItem(
    'vm_clock_days',
    String(offsetDays() + 1)
  );
}

const blank = () => ({
  balance: 0,
  streak: 0,
  best: 0,
  lastClaim: null,
  claimed: [],
  pendingFree: 0,
  history: [],
});

export const getRewards = (user) => ({
  ...blank(),
  ...(user.coins || {}),
});

function addTx(c, type, amount, label) {
  c.balance += amount;

  c.history = [
    {
      id: uid('tx'),
      type,
      amount,
      label,
      at: Date.now(),
      day: dayKey(),
    },
    ...c.history,
  ].slice(0, 100);
}

const save = (user, c) => updateUser(user.id, { coins: c });

/** True if today's login reward is still available. */
export const canClaim = (user) =>
  getRewards(user).lastClaim !== dayKey();

export async function claimDaily(user) {
  await delay(200);

  const c = getRewards(user);
  const today = dayKey();

  if (c.lastClaim === today) {
    throw fail('claimed', 'Already claimed today.');
  }

  const gap = c.lastClaim
    ? dayDiff(c.lastClaim, today)
    : null;

  const reset = gap === null || gap > 1 + COIN_RULES.graceDays;
  const wasReset = gap !== null && reset;

  c.streak = reset ? 1 : c.streak + 1;
  c.best = Math.max(c.best, c.streak);
  c.lastClaim = today;
  c.claimed = [...c.claimed, today].slice(-60);

  const amount = Math.min(
    COIN_RULES.baseDaily +
    (c.streak - 1) * COIN_RULES.streakBonusPerDay,
    COIN_RULES.maxDaily
  );

  addTx(c, 'daily', amount, `Day ${c.streak} login`);

  const goalHit = c.streak % COIN_RULES.streakGoal === 0;

  if (goalHit) c.pendingFree += 1;

  return {
    user: await save(user, c),
    amount,
    streak: c.streak,
    goalHit,
    wasReset,
  };
}

export async function chooseStreakReward(user, which) {
  const c = getRewards(user);

  if (c.pendingFree <= 0) {
    throw fail('none', 'No streak reward waiting.');
  }

  c.pendingFree -= 1;

  addTx(
    c,
    'streak',
    0,
    `${COIN_RULES.streakGoal}-day streak reward: free ${
      which === 'mcq' ? 'MCQ session' : 'mock interview'
    }`
  );

  return updateUser(user.id, {
    coins: c,
    quota: {
      ...user.quota,
      [which]: user.quota[which] + 1,
    },
  });
}

/** once: a key so one-off rewards (profile setup) are only paid once. */
export async function earnCoins(user, type, amount, label, once) {
  const c = getRewards(user);

  if (once && c.history.some((h) => h.type === once)) {
    return user;
  }

  addTx(c, once || type, amount, label);

  const saved = await save(user, c);

  return type === 'mcq' || type === 'interview'
    ? settleInvite(saved, COIN_RULES, getRewards, addTx)
    : saved;
}

export async function redeem(user, which) {
  await delay(200);

  const cost = which === 'mcq'
    ? COIN_RULES.redeemMcq
    : COIN_RULES.redeemInterview;

  const c = getRewards(user);

  if (c.balance < cost) {
    throw fail('funds', 'Not enough coins.');
  }

  addTx(
    c,
    'redeem',
    -cost,
    `Redeemed for 1 ${
      which === 'mcq' ? 'MCQ session' : 'mock interview'
    }`
  );

  return updateUser(user.id, {
    coins: c,
    quota: {
      ...user.quota,
      [which]: user.quota[which] + 1,
    },
  });
}

/** Demo only: jump the streak to N so the 30-day reward can be tried without waiting a month. */
export async function demoSetStreak(user, n) {
  const c = getRewards(user);

  c.streak = n;
  c.best = Math.max(c.best, n);
  c.lastClaim = dayKey(-1);

  return save(user, c);
}