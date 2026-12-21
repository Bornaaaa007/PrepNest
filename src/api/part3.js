
// Mock API for Part 3: readiness check, AI mock interview, coins and streaks.
import { charge } from './wallet';
import { updateUser } from './index';
import { available, spend, canViva, spendViva } from './quota';
import { settleInvite } from './invites';
import { basics, levelFor } from '../data/basics';
import { INTERVIEW_PLAN, bankRequestCount, buildQuestions, common, githubRequestCount, plannedBase, plannedTotal, verifyPlan } from '../data/interviewBank';
import { isCloudId } from '../lib/supabase';
import { supabase } from '../lib/supabase';
import { candidateSkills, fetchBankQuestions, rememberAsked } from './interviewQuestions';

import * as cloud from './cloud';
import { startBackendSession } from './backendSession';
import { demoDecision, demoSessionParts } from './demoMode';
import { fetchKeywordScores } from './scoring';

const delay = (ms = 250) => new Promise((r) => setTimeout(r, ms));

const GITHUB_API = import.meta.env.VITE_GITHUB_API_URL;
const githubSyncInflight = new Map();

async function getGithubAccessToken() {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  return data.session?.access_token || null;
}

async function requestGithubSync(prep) {
  if (!GITHUB_API || !prep?.github) return null;

  try {
    const token = await getGithubAccessToken();

    if (!token) {
      console.log('[github sync] No Supabase session.');
      return null;
    }

    const res = await fetch(`${GITHUB_API.replace(/\/$/, '')}/github/sync`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ profile: prep.github }),
      signal: AbortSignal.timeout(120000),
    });

    if (!res.ok) {
      console.error('[github sync] Failed:', await res.text());
      return null;
    }

    return await res.json();
  } catch (error) {
    console.error('[github sync] Error:', error);
    return null;
  }
}

export function prewarmGithub(prep) {
  if (!GITHUB_API || !prep?.github) return Promise.resolve(null);

  const key = prep.github.trim().toLowerCase();

  if (githubSyncInflight.has(key)) {
    return githubSyncInflight.get(key);
  }

  const request = requestGithubSync(prep).finally(() => {
    githubSyncInflight.delete(key);
  });

  githubSyncInflight.set(key, request);
  return request;
}

async function fetchSavedGithubQuestions(prep, count = 1) {
  if (!GITHUB_API) {
    console.log('[github questions] SKIPPED: VITE_GITHUB_API_URL is not set');
    return [];
  }

  if (!prep?.github) {
    console.log('[github questions] SKIPPED: no GitHub link in profile');
    return [];
  }

  try {
    const token = await getGithubAccessToken();

    if (!token) {
      console.log('[github questions] SKIPPED: no Supabase login session');
      return [];
    }

    // This calls PrepNest's backend, which should generate questions from
    // repository data already saved during setup. It must not fetch GitHub
    // repositories again at interview start.
    const res = await fetch(
      `${GITHUB_API.replace(/\/$/, '')}/interview-questions`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          role: prep.designation || '',
          level: prep.level || 'fresher',
          count,
        }),
        signal: AbortSignal.timeout(90000),
      }
    );

    if (!res.ok) {
      console.error('[github questions] Failed:', res.status, await res.text());
      return [];
    }

    const data = await res.json();
    const questions = data.questions || [];

    console.log(`[github questions] got ${questions.length} of ${count}`);
    return questions;
  } catch (error) {
    console.error('[github questions] Error:', error);
    return [];
  }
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
// 1. Cross-field readiness check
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

/**
 * Parses the actual CvProfile response from backend/app/schemas.py.
 *
 * Backend response fields:
 * - skills: [{ name, confidence, sources }]
 * - years_of_experience: number
 * - projects: [{ name, summary, tech }]
 * - education: string | null
 * - detected_role: string | null
 *
 * - experience: [{ role, org }]
 * - gap_years: number
 * All parsed fields stay editable by the user before the interview starts.
 */
export async function parseCv(file, user, majorLabel) {
  const out = {
    fileName: file.name,
    education: majorLabel || '',
    skills: '',
    projects: '',
    projectDetails: [],
    yearsOfExperience: 0,
    gapYears: 0,
    experience: '',
    detectedRole: '',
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

    const res = await fetch(`${api.replace(/\/$/, '')}/profile/cv`, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(20000),
    });

    console.log('[cv] status', res.status);

    if (!res.ok) {
      console.error('[cv] Failed:', await res.text());
      return out;
    }

    const data = await res.json();

    const skills = Array.isArray(data.skills) ? data.skills : [];
    const projects = Array.isArray(data.projects) ? data.projects : [];

    const skillNames = skills
      .map((skill) => typeof skill === 'string' ? skill : skill?.name)
      .filter(Boolean);

    const projectNames = projects
      .map((project) => typeof project === 'string' ? project : project?.name)
      .filter(Boolean);

    const years = Number(data.years_of_experience);
    const gap = Number(data.gap_years);

    // Backend returns experience as [{ role, org }]. The setup form edits it as one text line.
    const experience = (Array.isArray(data.experience) ? data.experience : [])
      .map((e) => [e?.role, e?.org].filter(Boolean).join(' at '))
      .filter(Boolean)[0] || '';

    const parsed = {
      ...out,
      education: data.education || out.education,
      skills: skillNames.join(', '),
      projects: projectNames.join(', '),
      projectDetails: projects,
      yearsOfExperience: Number.isFinite(years) ? years : 0,
      gapYears: Number.isFinite(gap) ? gap : 0,
      experience,
      detectedRole: data.detected_role || '',
    };

    console.log('[cv] parsed profile:', parsed);
    return parsed;
  } catch (error) {
    console.error('[cv] FAILED', error);
    return out;
  }
}

export async function createInterview(
  user,
  { lang, subtitles, minutes, audioOnly, cv, allowRecording, orgQuestions = null, course = null, courseName = '', vivaQuestions = null }
) {
  await delay(300);

  if (course ? !canViva(user, course) : available(user, 'interview') <= 0) {
    throw fail('quota', 'No mock interviews left.');
  }

  const track = user.prep?.track || 'tech';

  const ownSet = orgQuestions?.length ? orgQuestions : null; // the student chose their organization's questions
  const viva = course && vivaQuestions?.length ? vivaQuestions : null; // a course viva: the backend planned the questions
  const demo = ownSet || viva ? null : await demoDecision();

  if (demo) {
    let parts;
    try {
      parts = await demoSessionParts(demo.reason);
    } catch {
      throw fail('demo', 'The demo interview is not available on this device yet. Open PrepNest once with internet, then try again.');
    }

    return commitSession(user, {
      id: uid('i'),
      backendId: parts.sessionId,
      demo: true,
      userId: user.id,
      lang: parts.lang,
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

  let questions;
  if (viva) {
    questions = viva; // no intro and no CV or GitHub questions: the whole list is the course
  } else if (ownSet) {
    // Intro, then the organization's questions (shuffled). If the set is smaller than the plan, the interview is just shorter.
    const need = Math.max(plannedBase(minutes) - 1, 1);
    questions = [common.intro, ...[...ownSet].sort(() => Math.random() - 0.5).slice(0, need)];
  } else {
    console.log(
      '[interview] building list | minutes =',
      minutes,
      '| plan =',
      INTERVIEW_PLAN[minutes],
      '| planned total =',
      plannedTotal(minutes)
    );

    // GitHub questions come from repository digests already saved by the backend.
    // The bank questions are fetched independently.
    const [github, bankQuestions] = await Promise.all([
      fetchSavedGithubQuestions(user.prep, githubRequestCount(minutes)),
      fetchBankQuestions(user.prep, cv, bankRequestCount(minutes)),
    ]);

    questions = buildQuestions({
      track,
      cv,
      level: user.prep?.level,
      minutes,
      github,
      bankQuestions,
    });
  }

  console.log(
    '[interview] questions:',
    questions.map((q) => `${q.id} (${q.kind})`)
  );

  console.log('[cv] given to the interview:', cv || 'NOTHING (no CV)');

  if (!ownSet && !viva) {
    verifyPlan(minutes, questions, {
      cv,
      githubLink: user.prep?.github,
    });
  }

  if (!viva) rememberAsked(questions);

  const allSkills = [...new Set(candidateSkills(user.prep, cv))];

  const backend = await startBackendSession(user, {
    lang,
    audioOnly,
    subtitles,
    minutes,
    questions,
    skills: allSkills,
    course: viva ? course : null,
  });

  if (viva && !backend?.session_id) {
    // A viva is scored on the server; the local flow cannot score it, so do not start one.
    throw fail('viva', 'Could not start the viva: the server did not answer. Please try again.');
  }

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
    ...(viva ? { course, courseLabel: courseName } : {}),
  };

  return commitSession(user, session);
}

async function commitSession(user, session) {
  const paid = session.course ? await charge(user, 'viva', session.course) : await charge(user, 'interview');
  session.funding = paid.source;

  write(`vm_interview_${session.id}`, session);

  return { session, user: paid.user };
}

export async function getInterview(id) {
  return read(`vm_interview_${id}`, null);
}

export async function saveInterview(s) {
  if (read(`vm_interview_${s.id}`, null)?.status !== 'void') {
    write(`vm_interview_${s.id}`, s);
  }
}

export const DEPTH = {
  fresher: { maxFollowups: 2, minWords: 15 },
  junior: { maxFollowups: 2, minWords: 20 },
  mid: { maxFollowups: 3, minWords: 25 },
};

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
    backendId: session.backendId || null,
    overall,
    answers,
    delivery,
    tech: {
      total: techs.length,
      correct: techs.filter((a) => a.scores.verdict === 'correct').length,
      acceptable: techs.filter((a) => a.scores.verdict === 'acceptable').length,
    },
    rating: null,
    recording: !!session.allowRecording,
    ...(session.course ? { course: session.course, courseLabel: session.courseLabel } : {}),
  };

  if (isCloudId(session.userId)) {
    try {
      await cloud.saveReport(report);
    } catch {
      let saved = false;
      try {
        // The login token may have expired during a long session: refresh it and try once more.
        await supabase?.auth.refreshSession();
        await cloud.saveReport(report);
        saved = true;
      } catch { /* still failing: keep the report locally and retry later */ }
      if (!saved) {
        write(
          pendKey(session.userId),
          [report, ...read(pendKey(session.userId), [])]
        );
      }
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

export async function syncBackendScore(userId, id, overall) {
  if (!Number.isFinite(overall)) return;
  const patch = (list) => list.map((r) => (r.id === id ? { ...r, overall } : r));

  if (isCloudId(userId)) {
    try {
      await cloud.syncBackendScore(userId, id, overall);
    } catch {
      // Keep the locally computed score.
    }
    write(pendKey(userId), patch(read(pendKey(userId), [])));
    return;
  }

  const key = `vm_interviews_${userId}`;
  write(key, patch(read(key, [])));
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

export const recordings = new Map();

export const COIN_RULES = {
  baseDaily: 5, // slides: 5 coins per daily login (flat), so 25 coins = 5 logins, 200 coins = 40 logins
  streakBonusPerDay: 0,
  maxDaily: 5,
  graceDays: 1,
  streakGoal: 30,
  profile: 20,
  mcqSession: 10, // finish bonus, first completion only
  interviewSession: 10, // finish bonus, first completion only
  invite: 50,
  invited: 20,
  redeemMcq: 25, // 1 MCQ package
  redeemInterview: 200, // 1 mock interview
};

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

export async function earnCoins(user, type, amount, label, once) {
  const c = getRewards(user);

  // older builds paid every session under the plain type ('mcq', 'interview'): that also counts as the first one
  if (once && c.history.some((h) => h.type === once || (once === `${type}_first` && h.type === type))) {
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

export async function demoSetStreak(user, n) {
  const c = getRewards(user);

  c.streak = n;
  c.best = Math.max(c.best, n);
  c.lastClaim = dayKey(-1);

  return save(user, c);
}
