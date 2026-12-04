// Mock API for Part 4: IELTS, analytics, notifications, billing, organization portal v2.
// Same rule as the other api files: keep function names, swap bodies for fetch() calls later.
// NOTE: IELTS writing/speaking grading here is a heuristic DEMO. The real system sends text to an LLM with the IELTS rubric.
import { getUser, updateUser, listResults, getQuestion, getMistakes } from './index';
import { listInterviews, getRewards, canClaim } from './part3';
import { listOrders, PLANS } from './part2';
import { questions } from '../data/questions';
import { available } from './quota';
import { rawToBand, roundBand } from '../data/ielts';

const delay = (ms = 250) => new Promise((r) => setTimeout(r, ms));
const read = (k, f) => { try { return JSON.parse(localStorage.getItem(k)) ?? f; } catch { return f; } };
const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const uid = (p) => `${p}_${Math.random().toString(36).slice(2, 9)}`;
const fail = (code, message) => Object.assign(new Error(message), { code });
const clamp = (n, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, n));
const DAY = 864e5;

// =====================================================================
// 1. IELTS (FR-7.1 to FR-7.7). IELTS credits are separate from job-prep quotas (FR-7.7).
// =====================================================================
export let IELTS_FREE = 3;
export const setIeltsFree = (n) => { IELTS_FREE = n; };
export const IELTS_PACK = { id: 'ielts-pack', en: 'IELTS pack', bn: 'আইইএলটিএস প্যাক', mcq: 0, interview: 0, ielts: 5, price: 300 };
export const ieltsCredits = (user) => user.ieltsQuota ?? IELTS_FREE;

export async function listIelts(userId) { return read(`vm_ielts_${userId}`, []); }

export async function saveIelts(user, attempt) {
  await delay(200);
  const left = ieltsCredits(user);
  if (left <= 0) throw fail('quota', 'No IELTS credits left.');
  const entry = { id: uid('ie'), at: Date.now(), ...attempt };
  write(`vm_ielts_${user.id}`, [entry, ...read(`vm_ielts_${user.id}`, [])]);
  const updated = await updateUser(user.id, { ieltsQuota: left - 1 });
  return { entry, user: updated };
}

export function gradeObjective(test, answers) {
  const items = test.questions.map((q) => {
    const a = answers[q.id];
    let ok = false;
    if (q.type === 'fill') ok = !!a && q.answers.includes(String(a).trim().toLowerCase());
    else ok = a === q.answer;
    return { id: q.id, picked: a ?? null, correct: ok };
  });
  const correct = items.filter((i) => i.correct).length;
  const { raw, band } = rawToBand(correct, items.length);
  return { items, correct, total: items.length, raw, band };
}

const GRAMMAR = [
  [/\bi (am|was|have|think|will)\b/, 'lowercase "i"'], [/\bdont\b|\bcant\b|\bwont\b/i, 'missing apostrophe'],
  [/\b(peoples|informations|advices|furnitures)\b/i, 'uncountable or plural noun error'],
  [/\b(he|she|it) (have|do|go)\b/i, 'subject-verb agreement'], [/\bmore better\b|\bmost best\b/i, 'double comparative'],
  [/ {2,}/, 'extra spaces'], [/\b(a) [aeiou]\w+/i, '"a" before a vowel sound'],
];
const LINKERS = ['however', 'moreover', 'furthermore', 'in addition', 'on the other hand', 'for example', 'for instance', 'as a result', 'therefore', 'in conclusion', 'firstly', 'secondly', 'finally', 'whereas', 'although', 'while', 'overall'];
const wc = (s) => (s.trim().match(/[\p{L}\p{N}'-]+/gu) || []).length;

/** Heuristic estimate against the four IELTS writing criteria. */
export async function gradeWriting(task, text) {
  await delay(900);
  const words = wc(text);
  const lower = text.toLowerCase();
  const paras = text.split(/\n\s*\n/).filter((p) => p.trim()).length;
  const sentences = text.split(/[.!?]+/).filter((s) => s.trim());
  const toks = lower.match(/[a-z']+/g) || [];
  const diversity = new Set(toks).size / Math.max(toks.length, 1);
  const long = toks.filter((w) => w.length >= 8).length / Math.max(toks.length, 1);
  const linkers = LINKERS.filter((l) => lower.includes(l)).length;
  const keyHits = task.keys.filter((k) => lower.includes(k)).length / task.keys.length;
  const issues = [...new Set(GRAMMAR.filter(([re]) => re.test(text)).map(([, k]) => k))];
  const avgLen = words / Math.max(sentences.length, 1);
  const lenFactor = Math.min(words / task.minWords, 1);
  const cap = 1 + lenFactor * 8; // very short answers cannot score high on any criterion
  const q = (v) => roundBand(clamp(Math.min(v, cap), 1, 9));
  const tr = q(2.5 + lenFactor * 3 + keyHits * 3 + (task.minWords === 250 && /(in my opinion|i believe|i think|i agree|i disagree)/.test(lower) ? 0.5 : 0));
  const cc = q(2.5 + Math.min(paras, 4) * 0.7 + Math.min(linkers, 5) * 0.55 + lenFactor);
  const lr = q(3 + diversity * 4 + long * 8 + lenFactor);
  const gra = q(7.5 - issues.length * 0.75 - (avgLen < 8 ? 1.2 : 0) - (avgLen > 32 ? 1 : 0) + (lenFactor - 1));
  const band = roundBand((tr + cc + lr + gra) / 4);
  const tips = [];
  if (words < task.minWords) tips.push('short');
  if (paras < (task.minWords === 250 ? 4 : 3)) tips.push('paras');
  if (linkers < 3) tips.push('linkers');
  if (diversity < 0.55) tips.push('vocab');
  if (issues.length) tips.push('grammar');
  if (keyHits < 0.4) tips.push('relevance');
  return { band, criteria: { tr, cc, lr, gra }, words, issues, tips };
}

/** Heuristic speaking estimate from transcripts. confidence (0-1) comes from browser speech recognition when available. */
export async function gradeSpeaking(answers) {
  await delay(900);
  const all = answers.map((a) => a.text).join(' ');
  const words = wc(all);
  const avgWords = words / Math.max(answers.filter((a) => a.text.trim()).length, 1);
  const lower = all.toLowerCase();
  const toks = lower.match(/[a-z']+/g) || [];
  const fillers = (lower.match(/\b(um|uh|umm|er|like|you know|i mean|actually|basically)\b/g) || []).length;
  const diversity = new Set(toks).size / Math.max(toks.length, 1);
  const issues = [...new Set(GRAMMAR.filter(([re]) => re.test(all)).map(([, k]) => k))];
  const conf = answers.map((a) => a.confidence).filter((c) => typeof c === 'number');
  const cap = Math.max(2, Math.min(9, words / 12)); // very short answers cannot score high
  const q = (v) => roundBand(clamp(Math.min(v, cap), 1, 9));
  const fluency = q(3 + Math.min(avgWords / 40, 1.4) * 2.6 - Math.min(fillers, 8) * 0.25 + (words > 120 ? 0.5 : 0));
  const vocabulary = q(3 + diversity * 5 + (toks.filter((w) => w.length >= 8).length / Math.max(toks.length, 1)) * 6);
  const grammar = q(7 - issues.length * 0.8 - (avgWords < 12 ? 1 : 0));
  const pronunciation = conf.length ? q(3 + (conf.reduce((a, b) => a + b, 0) / conf.length) * 5) : null;
  const parts = [fluency, vocabulary, grammar, ...(pronunciation ? [pronunciation] : [])];
  return { band: roundBand(parts.reduce((a, b) => a + b, 0) / parts.length), criteria: { fluency, vocabulary, grammar, pronunciation }, words, fillers, issues };
}

// full mock progress (FR-7.5)
export const getMock = (userId) => read(`vm_ielts_mock_${userId}`, null);
export const startMock = (userId) => write(`vm_ielts_mock_${userId}`, { startedAt: Date.now(), bands: {} });
export function recordMock(userId, section, band) {
  const m = getMock(userId); if (!m) return null;
  m.bands[section] = band; write(`vm_ielts_mock_${userId}`, m); return m;
}
export const clearMock = (userId) => localStorage.removeItem(`vm_ielts_mock_${userId}`);

// =====================================================================
// 2. Personal analytics (FR-8.1 to FR-8.7)
// =====================================================================
export const ANALYTICS_MIN = { mcq: 5, interview: 5 };

export async function getAnalytics(user) {
  const results = (await listResults(user.id)).filter((r) => !r.retry);
  const interviews = await listInterviews(user.id);
  const mistakes = await getMistakes(user.id);
  const unlocked = results.length >= ANALYTICS_MIN.mcq && interviews.length >= ANALYTICS_MIN.interview;

  const topic = {}; const diff = { easy: [0, 0], medium: [0, 0], hard: [0, 0] }; const typ = {};
  let timeSum = 0; let qCount = 0;
  results.forEach((r) => {
    timeSum += r.timeSec || 0; qCount += r.total;
    r.items.forEach((i) => {
      const q = r.demoItems ? i.q : getQuestion(i.id); if (!q) return;
      const ty = i.type || q.type || 'mcq'; const tt = typ[ty] || (typ[ty] = [0, 0]); tt[1]++; if (i.correct) tt[0]++;
      const k = q.subject; topic[k] = topic[k] || [0, 0]; topic[k][1]++; if (i.correct) topic[k][0]++;
      const d = diff[q.difficulty] || (diff[q.difficulty] = [0, 0]); d[1]++; if (i.correct) d[0]++;
    });
  });
  const topics = Object.entries(topic).map(([subject, [c, n]]) => ({ subject, pct: Math.round((c / n) * 100), n })).sort((a, b) => b.pct - a.pct);
  const difficulty = Object.entries(diff).filter(([, v]) => v[1]).map(([k, [c, n]]) => ({ level: k, pct: Math.round((c / n) * 100), n }));
  const byType = ['mcq', 'short', 'open'].filter((k) => typ[k]).map((k) => ({ type: k, pct: Math.round((typ[k][0] / typ[k][1]) * 100), n: typ[k][1] }));
  const trend = [...results].reverse().map((r) => ({ at: r.finishedAt, pct: Math.round((r.correct / r.total) * 100) }));
  const mcqAvg = results.length ? Math.round(trend.reduce((a, b) => a + b.pct, 0) / trend.length) : null;

  const avgOf = (fn) => { const v = interviews.map(fn).filter((x) => typeof x === 'number'); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null; };
  const skills = {
    communication: avgOf((r) => r.overall),
    confidence: avgOf((r) => (r.delivery.pace === 'good' ? 85 : r.delivery.pace ? 62 : null)),
    posture: avgOf((r) => r.delivery.posture),
    fluency: avgOf((r) => r.delivery.fluency),
    answerQuality: avgOf((r) => { const a = r.answers.filter((x) => !x.skipped && x.scores); return a.length ? a.reduce((n, x) => n + x.scores.overall, 0) / a.length : null; }),
    cvAnswers: avgOf((r) => { const a = r.answers.filter((x) => x.question?.kind === 'cv' && x.scores); return a.length ? a.reduce((n, x) => n + x.scores.overall, 0) / a.length : null; }),
  };
  const intAvg = avgOf((r) => r.overall);
  const levelBonus = { ready: 0, needs: -5, not: -12 }[user.prep?.readiness?.level] ?? 0;
  const lvAdj = { fresher: 0, junior: -3, mid: -6 }[user.prep?.level] ?? 0; // FR-8.6: higher expectations at higher levels
  const parts = [mcqAvg, intAvg].filter((x) => x != null);
  const readiness = parts.length ? clamp(Math.round(parts.reduce((a, b) => a + b, 0) / parts.length) + levelBonus + lvAdj) : null;
  const rw = getRewards(user);
  return {
    unlocked, counts: { mcq: results.length, interview: interviews.length }, topics, difficulty, byType, trend,
    interviewTrend: [...interviews].reverse().map((r) => ({ at: r.finishedAt, pct: r.overall })),
    avgSecPerQ: qCount ? Math.round(timeSum / qCount) : null, mcqAvg, intAvg, skills, readiness,
    mistakes: mistakes.length, streak: rw.streak, coins: rw.balance, canClaim: canClaim(user),
    hasDemo: results.some((r) => r.demo) || interviews.some((r) => r.demo),
  };
}

/** Demo only: fills the account with 6 MCQ sessions + 5 interviews so the full analytics dashboard can be previewed. */
export async function seedAnalyticsDemo(user) {
  await delay(400);
  const track = user.prep?.track;
  const mcqs = questions.filter((q) => (q.type || 'mcq') === 'mcq'); // demo sessions use options and answers
  let pool = mcqs.filter((q) => !track || q.tracks.includes(track)); if (pool.length < 10) pool = mcqs;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const bias = {}; [...new Set(pool.map((q) => q.subject))].forEach((s) => { bias[s] = rnd(0.35, 0.9); });
  const rKey = `vm_results_${user.id}`; const iKey = `vm_interviews_${user.id}`;
  const results = Array.from({ length: 6 }, (_, n) => {
    const picks = [...pool].sort(() => Math.random() - 0.5).slice(0, 10);
    const items = picks.map((q) => { const ok = Math.random() < Math.min(bias[q.subject] + n * 0.03, 0.95); return { id: q.id, q: { subject: q.subject, difficulty: q.difficulty }, picked: ok ? q.answer : (q.answer + 1) % 4, correct: ok, skipped: false }; });
    const correct = items.filter((i) => i.correct).length;
    return { id: uid('demo'), userId: user.id, mode: n % 2 ? 'exam' : 'practice', label: 'Demo session', retry: false, total: 10, correct, wrong: 10 - correct, skipped: 0, score: correct, negative: false, timeSec: Math.round(rnd(250, 600)), items, demo: true, demoItems: true, finishedAt: Date.now() - (6 - n) * 2 * DAY };
  }).reverse();
  const interviews = Array.from({ length: 5 }, (_, n) => ({
    id: uid('demoint'), userId: user.id, demo: true, finishedAt: Date.now() - (5 - n) * 3 * DAY, lang: n % 2 ? 'bn' : 'en', overall: Math.round(rnd(48, 62) + n * 5),
    answers: [{ question: { kind: 'cv' }, scores: { overall: Math.round(rnd(45, 80)) } }, { question: { kind: 'tech' }, scores: { overall: Math.round(rnd(40, 85)) } }],
    delivery: { pace: n > 1 ? 'good' : 'slow', posture: Math.round(rnd(65, 95)), fluency: n % 2 ? null : Math.round(rnd(55, 85)) },
    tech: { total: 4, correct: 1 + (n % 3), acceptable: 1 }, rating: null,
  })).reverse();
  write(rKey, [...results, ...read(rKey, [])].sort((a, b) => b.finishedAt - a.finishedAt));
  write(iKey, [...interviews, ...read(iKey, [])].sort((a, b) => b.finishedAt - a.finishedAt));
  return true;
}
export async function clearAnalyticsDemo(user) {
  write(`vm_results_${user.id}`, read(`vm_results_${user.id}`, []).filter((r) => !r.demo));
  write(`vm_interviews_${user.id}`, read(`vm_interviews_${user.id}`, []).filter((r) => !r.demo));
}

// =====================================================================
// 3. Notifications (section 4.11). Delivered in-app here; email/SMS are sent by the real backend.
// =====================================================================
export const NOTIF_TYPES = ['streak', 'reward', 'balance', 'report', 'plan', 'payment', 'student', 'system'];
const nKey = (id) => `vm_notifs_${id}`;
const pKey = (id) => `vm_notif_prefs_${id}`;
export const getPrefs = (userId) => ({ email: true, sms: false, types: Object.fromEntries(NOTIF_TYPES.map((k) => [k, true])), ...read(pKey(userId), {}) });
export async function setPrefs(userId, prefs) { write(pKey(userId), prefs); }

/** Adds a notification once per dedupe key. */
export function pushNotification(userId, { key, type, title, body, link }) {
  const list = read(nKey(userId), []);
  if (key && list.some((n) => n.key === key)) return false;
  write(nKey(userId), [{ id: uid('n'), key, type, title, body, link, at: Date.now(), read: false }, ...list].slice(0, 80));
  return true;
}
export async function listNotifications(userId) {
  const prefs = getPrefs(userId);
  return read(nKey(userId), []).filter((n) => prefs.types[n.type] !== false);
}
export async function unreadCount(userId) { return (await listNotifications(userId)).filter((n) => !n.read).length; }
export async function markRead(userId, id) { write(nKey(userId), read(nKey(userId), []).map((n) => (n.id === id ? { ...n, read: true } : n))); }
export async function markAllRead(userId) { write(nKey(userId), read(nKey(userId), []).map((n) => ({ ...n, read: true }))); }
export async function clearNotifications(userId) { write(nKey(userId), []); }

/** Looks at the account and creates any notification that is due. Call it when the app loads or the user opens the bell. */
export async function syncNotifications(user) {
  const id = user.id; const today = new Date().toISOString().slice(0, 10);
  pushNotification(id, { key: 'welcome', type: 'system', title: { en: 'Welcome to PrepNest', bn: 'ভিভামেজে স্বাগতম' }, body: { en: 'Notifications about your sessions, rewards and plan appear here.', bn: 'আপনার সেশন, রিওয়ার্ড ও প্ল্যান সম্পর্কিত নোটিফিকেশন এখানে দেখা যাবে।' } });
  if (user.role === 'org') {
    const students = await listStudentsV2(user);
    students.filter((s) => !s.demo).forEach((s) => pushNotification(id, { key: `joined_${s.id}`, type: 'student', title: { en: 'New student joined', bn: 'নতুন শিক্ষার্থী যুক্ত হয়েছে' }, body: { en: `${s.name} joined with code ${s.code}.`, bn: `${s.name} কোড ${s.code} দিয়ে যুক্ত হয়েছে।` }, link: '/org' }));
    const plan = getOrgPlan(id);
    if (plan && plan.expiresAt - Date.now() < 7 * DAY) pushNotification(id, { key: `orgexp_${plan.expiresAt}`, type: 'plan', title: { en: 'Your plan expires soon', bn: 'আপনার প্ল্যানের মেয়াদ শীঘ্রই শেষ হবে' }, body: { en: 'Renew or top up to keep your students active.', bn: 'শিক্ষার্থীদের সক্রিয় রাখতে নবায়ন বা টপ-আপ করুন।' }, link: '/org' });
    return;
  }
  const rw = getRewards(user);
  if (canClaim(user)) pushNotification(id, { key: `streak_${today}`, type: 'streak', title: { en: 'Claim today\'s coins', bn: 'আজকের কয়েন নিন' }, body: { en: rw.streak ? `Keep your ${rw.streak}-day streak going.` : 'Log in each day to build a streak.', bn: rw.streak ? `আপনার ${rw.streak} দিনের স্ট্রিক ধরে রাখুন।` : 'স্ট্রিক গড়তে প্রতিদিন লগইন করুন।' }, link: '/rewards' });
  if (rw.pendingFree > 0) pushNotification(id, { key: `reward_${rw.pendingFree}_${rw.best}`, type: 'reward', title: { en: 'A free session is waiting', bn: 'একটি ফ্রি সেশন অপেক্ষা করছে' }, body: { en: 'Your streak reward is ready. Choose it on the Rewards page.', bn: 'আপনার স্ট্রিক রিওয়ার্ড প্রস্তুত। রিওয়ার্ড পেজে বেছে নিন।' }, link: '/rewards' });
  if (available(user, 'mcq') <= 1 || available(user, 'interview') <= 0) pushNotification(id, { key: `low_${available(user, 'mcq')}_${available(user, 'interview')}`, type: 'balance', title: { en: 'Sessions running low', bn: 'সেশন কমে আসছে' }, body: { en: `You have ${available(user, 'mcq')} MCQ and ${available(user, 'interview')} interview sessions left.`, bn: `আপনার ${available(user, 'mcq')}টি MCQ ও ${available(user, 'interview')}টি ইন্টারভিউ সেশন বাকি।` }, link: '/pricing' });
  (await listInterviews(id)).filter((r) => !r.demo).forEach((r) => pushNotification(id, { key: `rep_${r.id}`, type: 'report', title: { en: 'Interview report ready', bn: 'ইন্টারভিউ রিপোর্ট প্রস্তুত' }, body: { en: `Your interview scored ${r.overall}/100.`, bn: `আপনার ইন্টারভিউ স্কোর ${r.overall}/100।` }, link: `/interview/report/${r.id}` }));
  (await listOrders(id)).forEach((o) => {
    if (o.status === 'paid') pushNotification(id, { key: `pay_${o.id}`, type: 'payment', title: { en: 'Payment received', bn: 'পেমেন্ট গৃহীত হয়েছে' }, body: { en: `Tk ${o.amount} paid. Invoice is ready.`, bn: `Tk ${o.amount} পরিশোধিত। ইনভয়েস প্রস্তুত।` }, link: `/billing/invoice/${o.id}` });
    if (o.expiresAt && o.status === 'paid' && o.expiresAt - Date.now() < 5 * DAY) pushNotification(id, { key: `exp_${o.id}`, type: 'plan', title: { en: 'Monthly plan ends soon', bn: 'মাসিক প্ল্যান শীঘ্রই শেষ হবে' }, body: { en: 'Renew to keep your sessions coming.', bn: 'সেশন চালু রাখতে নবায়ন করুন।' }, link: '/pricing' });
  });
}

// =====================================================================
// 4. Billing (FR-10.3 to FR-10.5): history, invoices, refunds, bank confirmation
// =====================================================================
export const VAT_RATE = 0.15; // placeholder: confirm the applicable VAT treatment with an accountant
export const ALL_PLANS = PLANS; // PLANS already includes the IELTS pack
export const planName = (o) => ALL_PLANS.find((p) => p.id === o.planId) || ORG_PLANS.find((p) => p.id === o.planId) || { en: o.planId, bn: o.planId };
export const planIncludes = (p) => ({ mcq: p.mcq, interview: p.interview, ielts: p.ielts || 0 });
export async function getOrder(id) { return read('vm_orders', []).find((o) => o.id === id) || null; }
export const invoiceParts = (amount) => { const net = Math.round((amount / (1 + VAT_RATE)) * 100) / 100; return { net, vat: Math.round((amount - net) * 100) / 100, total: amount }; };
export async function requestRefund(orderId) {
  await delay(300);
  write('vm_orders', read('vm_orders', []).map((o) => (o.id === orderId && o.status === 'paid' ? { ...o, status: 'refund_requested' } : o)));
}
/** Demo only: stands in for the admin confirming a bank transfer. Adds the sessions to the buyer. */
export async function confirmBankOrder(orderId) {
  await delay(400);
  const orders = read('vm_orders', []); const o = orders.find((x) => x.id === orderId);
  if (!o || o.status !== 'pending') return null;
  write('vm_orders', orders.map((x) => (x.id === orderId ? { ...x, status: 'paid', paidAt: Date.now() } : x)));
  const u = await getUser(o.userId);
  if (u.role === 'org') return u;
  return updateUser(u.id, { quota: { mcq: u.quota.mcq + (o.mcq || 0), interview: u.quota.interview + (o.interview || 0) }, ...(o.ielts ? { ieltsQuota: ieltsCredits(u) + o.ielts } : {}) });
}

// =====================================================================
// 5. Organization portal v2 (FR-8.8 to FR-8.13, FR-2.3, FR-2.7, FR-10.5)
// =====================================================================
// PLACEHOLDER prices: admins will set these in the real system.
export const ORG_PLANS = [
  { id: 'org-50', en: 'Batch 50', bn: 'ব্যাচ ৫০', seats: 50, interviews: 10, mcq: 30, days: 90, price: 15000 },
  { id: 'org-100', en: 'Center 100', bn: 'সেন্টার ১০০', seats: 100, interviews: 10, mcq: 30, days: 90, price: 28000 },
  { id: 'org-250', en: 'Campus 250', bn: 'ক্যাম্পাস ২৫০', seats: 250, interviews: 12, mcq: 40, days: 180, price: 60000 },
];
export const TOPUP = { seat: 250, interview: 40, mcq: 12 }; // Tk per extra seat / interview / MCQ session

export const getOrgPlan = (orgId) => read(`vm_orgplan_${orgId}`, null);

export async function buyOrgPlan(orgUser, planId, method) {
  await delay(1100);
  const p = ORG_PLANS.find((x) => x.id === planId); if (!p) throw fail('plan', 'Plan not found.');
  const pending = method === 'bank';
  const order = { id: uid('ord'), userId: orgUser.id, planId, method, amount: p.price, status: pending ? 'pending' : 'paid', at: Date.now(), org: true };
  write('vm_orders', [order, ...read('vm_orders', [])]);
  if (!pending) {
    const prev = getOrgPlan(orgUser.id);
    const now = Date.now();
    write(`vm_orgplan_${orgUser.id}`, { planId, seats: p.seats + (prev?.extraSeats || 0), baseSeats: p.seats, extraSeats: prev?.extraSeats || 0, interviewsPer: p.interviews, mcqPer: p.mcq, startedAt: now, expiresAt: now + p.days * DAY });
  }
  return { order };
}
/** Mid-plan top up (FR-10.5): extra seats and/or extra sessions per student. */
export async function topUpOrgPlan(orgUser, { seats = 0, interviews = 0, mcq = 0 }, method) {
  await delay(900);
  const plan = getOrgPlan(orgUser.id); if (!plan) throw fail('noplan', 'Buy a plan first.');
  const students = (await listStudentsV2(orgUser)).length;
  const amount = seats * TOPUP.seat + interviews * TOPUP.interview * Math.max(students, 1) + mcq * TOPUP.mcq * Math.max(students, 1);
  if (!amount) throw fail('empty', 'Choose something to add.');
  write('vm_orders', [{ id: uid('ord'), userId: orgUser.id, planId: 'topup', method, amount, status: 'paid', at: Date.now(), org: true, note: `+${seats} seats, +${interviews} interviews, +${mcq} MCQ per student` }, ...read('vm_orders', [])]);
  write(`vm_orgplan_${orgUser.id}`, { ...plan, seats: plan.seats + seats, extraSeats: (plan.extraSeats || 0) + seats, interviewsPer: plan.interviewsPer + interviews, mcqPer: plan.mcqPer + mcq });
  return { amount };
}
export const topUpPrice = (seats, interviews, mcq, students) => seats * TOPUP.seat + (interviews * TOPUP.interview + mcq * TOPUP.mcq) * Math.max(students, 1);

const FIRST = ['Rafiq', 'Nusrat', 'Tanvir', 'Sadia', 'Imran', 'Farhana', 'Mahin', 'Tasnim', 'Arif', 'Mou', 'Shakib', 'Ritu', 'Habib', 'Jannat', 'Sohel', 'Lamia', 'Fahim', 'Nabila'];
const LAST = ['Hossain', 'Akter', 'Rahman', 'Chowdhury', 'Islam', 'Sultana', 'Ahmed', 'Khatun', 'Mia', 'Das'];
export const SUBJECTS = ['Bangla', 'English', 'Mathematics', 'General Knowledge', 'Bangladesh Affairs', 'Computer', 'Accounting'];

/** Demo only: creates 18 fake students with believable marks so the portal has something to show. */
export async function seedOrgDemo(orgUser) {
  await delay(400);
  const code = (await getOrgCodes2(orgUser.id))[0]?.code || 'DEMO100';
  const students = FIRST.map((f, i) => {
    const skill = 0.4 + Math.random() * 0.5; const n = 3 + Math.floor(Math.random() * 8);
    const trend = Array.from({ length: n }, (_, k) => ({ at: Date.now() - (n - k) * 3 * DAY, pct: clamp(Math.round(skill * 100 + k * 1.5 + (Math.random() - 0.5) * 22)) }));
    const topics = Object.fromEntries(SUBJECTS.map((s) => [s, clamp(Math.round(skill * 100 + (Math.random() - 0.5) * 45))]));
    const ints = Array.from({ length: Math.floor(Math.random() * 6) }, (_, k) => ({ at: Date.now() - (6 - k) * 4 * DAY, overall: clamp(Math.round(skill * 90 + (Math.random() - 0.4) * 20)) }));
    const lastAt = Date.now() - Math.floor(Math.random() * (i % 4 === 0 ? 20 : 5)) * DAY;
    return { id: uid('ds'), demo: true, name: `${f} ${LAST[i % LAST.length]}`, code, joinedAt: Date.now() - (10 + i * 2) * DAY, lastAt, sessions: n, accuracy: Math.round(trend.reduce((a, b) => a + b.pct, 0) / n), trend, topics, interviews: ints, interviewAvg: ints.length ? Math.round(ints.reduce((a, b) => a + b.overall, 0) / ints.length) : null };
  });
  write(`vm_demo_students_${orgUser.id}`, students);
}
export async function clearOrgDemo(orgId) { localStorage.removeItem(`vm_demo_students_${orgId}`); }
export const hasOrgDemo = (orgId) => read(`vm_demo_students_${orgId}`, []).length > 0;

/** Profile summary for organizations. Only built when the student ticked "share my profile" (section 7, FR-3.2). */
function profileView(prep) {
  if (!prep?.targetRole) return { empty: true };
  return { role: prep.targetRole, level: prep.level, fit: prep.fit, skills: prep.skills || [], extra: prep.extraSkills || [], education: (prep.education || []).map((e) => ({ degree: e.degree, field: e.field })) };
}
/** Consent-limited view of every student (real + demo): scores and summaries only, never raw audio/video (section 7). */
export async function listStudentsV2(orgUser) {
  const codes = new Set(read('vm_codes', []).filter((c) => c.orgId === orgUser.id).map((c) => c.code));
  const real = read('vm_users', []).filter((u) => u.org && codes.has(u.org.code));
  const realViews = await Promise.all(real.map(async (u) => {
    const results = (await listResults(u.id)).filter((r) => !r.retry);
    const ints = await listInterviews(u.id);
    const topic = {};
    results.forEach((r) => r.items.forEach((i) => { const q = getQuestion(i.id); if (!q) return; topic[q.subject] = topic[q.subject] || [0, 0]; topic[q.subject][1]++; if (i.correct) topic[q.subject][0]++; }));
    const trend = [...results].reverse().map((r) => ({ at: r.finishedAt, pct: Math.round((r.correct / r.total) * 100) }));
    const lastAt = Math.max(results[0]?.finishedAt || 0, ints[0]?.finishedAt || 0) || null;
    return {
      profile: u.shareProfile ? profileView(u.prep) : null,
      id: u.id, demo: false, name: u.name, code: u.org.code, joinedAt: u.org.joinedAt, lastAt, sessions: results.length,
      accuracy: trend.length ? Math.round(trend.reduce((a, b) => a + b.pct, 0) / trend.length) : null, trend,
      topics: Object.fromEntries(Object.entries(topic).map(([k, [c, n]]) => [k, Math.round((c / n) * 100)])),
      interviews: ints.map((r) => ({ at: r.finishedAt, overall: r.overall })), interviewAvg: ints.length ? Math.round(ints.reduce((a, r) => a + r.overall, 0) / ints.length) : null,
    };
  }));
  return [...realViews, ...read(`vm_demo_students_${orgUser.id}`, [])];
}
export async function removeStudent(orgUser, student) {
  await delay(250);
  if (student.demo) write(`vm_demo_students_${orgUser.id}`, read(`vm_demo_students_${orgUser.id}`, []).filter((s) => s.id !== student.id));
  else await updateUser(student.id, { org: null }); // frees the seat (FR-2.6)
}

export function batchAnalytics(students) {
  const active = students.filter((s) => s.accuracy != null);
  const avg = active.length ? Math.round(active.reduce((a, s) => a + s.accuracy, 0) / active.length) : null;
  const acc = {};
  students.forEach((s) => Object.entries(s.topics || {}).forEach(([k, v]) => { (acc[k] = acc[k] || []).push(v); }));
  const topics = Object.entries(acc).map(([subject, v]) => ({ subject, pct: Math.round(v.reduce((a, b) => a + b, 0) / v.length) })).sort((a, b) => a.pct - b.pct);
  const ranked = [...active].sort((a, b) => b.accuracy - a.accuracy);
  const weekAgo = Date.now() - 7 * DAY;
  return { avg, topics, top: ranked.slice(0, 5), bottom: [...ranked].reverse().slice(0, 5), activeWeek: students.filter((s) => s.lastAt && s.lastAt > weekAgo).length };
}

// ---- referral codes v2 (FR-2.3, FR-2.7) ----
async function getOrgCodes2(orgId) { return read('vm_codes', []).filter((c) => c.orgId === orgId); }
export async function deleteCode(code) { write('vm_codes', read('vm_codes', []).filter((c) => c.code !== code)); }
export async function regenerateCode(code) {
  const codes = read('vm_codes', []); const c = codes.find((x) => x.code === code); if (!c) return null;
  let next; do { next = `${c.code.slice(0, 3)}${Math.random().toString(36).slice(2, 6).toUpperCase()}`; } while (codes.some((x) => x.code === next));
  write('vm_codes', codes.map((x) => (x.code === code ? { ...x, code: next } : x)));
  // students already linked keep their seat and move to the new code
  write('vm_users', read('vm_users', []).map((u) => (u.org?.code === code ? { ...u, org: { ...u.org, code: next } } : u)));
  return next;
}
/** Usage log for one code + a flag when 3 or more students joined within 10 minutes of each other. */
export async function codeUsage(orgUser, code) {
  const students = (await listStudentsV2(orgUser)).filter((s) => s.code === code).sort((a, b) => a.joinedAt - b.joinedAt);
  let suspicious = false;
  for (let i = 2; i < students.length; i++) if (students[i].joinedAt - students[i - 2].joinedAt < 10 * 60 * 1000) suspicious = true;
  return { students, suspicious };
}
