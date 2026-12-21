/**
 * Mock API (localStorage). Every function is async and mirrors the REST contract in README.md.
 * To go live: keep the function names, replace each body with a fetch() call.
 * Demo values: OTP is always 123456. Referral codes: DEMO100 (valid), FULL001 (seats full), OLD2020 (expired).
 */
import { questions, bank } from '../data/questions';
import { typeOf, isWritten } from '../data/questionTypes';
import { gradeWritten } from './written';
import { available, spend } from './quota';
import { findInviter } from './invites';
import { pickQuestions } from '../utils/mix';
import { ensureStaffSeed } from './admin';
import { charge } from './wallet';
import { cloudEnabled, isCloudId } from '../lib/supabase';
import * as cloud from './cloud';
import { getOrgQuestion, orgIdOf, orgQuestions } from './orgsets';

const delay = (ms = 250) => new Promise((r) => setTimeout(r, ms));
const read = (k, fallback) => {
  try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; }
};
const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const uid = (p) => `${p}_${Math.random().toString(36).slice(2, 9)}`;
const hash = (s) => btoa(unescape(encodeURIComponent(s)));
const normalize = (s) => s.trim().toLowerCase().replace(/\s+/g, '');
const fail = (code, message) => Object.assign(new Error(message), { code });

export const OTP_DEMO = '123456';
const REFERRALS = {
  DEMO100: { org: 'Dhaka Job Prep Academy', status: 'ok' },
  FULL001: { org: 'Motijheel Coaching Hub', status: 'full' },
  OLD2020: { org: 'Old Batch Institute', status: 'expired' },
};
export let FREE_MCQ = 2;
export let FREE_INTERVIEW = 1;
export let UNLOCK_MCQ = 5;
export let UNLOCK_INTERVIEW = 5;
export function setQuotas(q) {
  FREE_MCQ = q.freeMcq; FREE_INTERVIEW = q.freeInterview; UNLOCK_MCQ = q.unlockMcq; UNLOCK_INTERVIEW = q.unlockInterview;
}

// ---------- auth ----------
export async function sendOtp(target) {
  await delay();
  if (!target) throw fail('invalid', 'Enter a phone number or email.');
  return { ok: true, demoCode: OTP_DEMO };
}
export async function verifyOtp(target, code) {
  await delay();
  if (code !== OTP_DEMO) throw fail('otp', 'That code is not correct. Check the code and try again.');
  return { ok: true };
}
export async function validateReferral(code) {
  await delay(200);
  const c = code.trim().toUpperCase();
  // codes created by organizations (see api/part2.js)
  const custom = read('vm_codes', []).find((x) => x.code === c);
  if (custom) {
    const used = read('vm_users', []).filter((u) => u.org?.code === c).length;
    if (!custom.active || (custom.expiresAt && custom.expiresAt < Date.now())) return { valid: false, reason: 'expired', org: custom.orgName };
    if (custom.limit && used >= custom.limit) return { valid: false, reason: 'full', org: custom.orgName };
    return { valid: true, org: custom.orgName };
  }
  const hit = REFERRALS[c];
  if (!hit) return { valid: false, reason: 'invalid' };
  if (hit.status !== 'ok') return { valid: false, reason: hit.status, org: hit.org };
  return { valid: true, org: hit.org };
}
export async function signupPersonal({ name, contact, password, referral, invite, kind }) {
  await delay();
  const users = read('vm_users', []);
  const key = normalize(contact);
  if (users.some((u) => u.key === key)) throw fail('exists', 'An account with this phone or email already exists. Log in instead.');
  let org = null;
  if (referral) {
    const r = await validateReferral(referral);
    if (r.valid) org = { name: r.org, code: referral.trim().toUpperCase(), joinedAt: Date.now() };
  }
  const invitedBy = invite ? findInviter(invite)?.id : undefined;
  const user = {
    id: uid('u'), role: 'personal', kind: kind === 'student' ? 'student' : 'candidate', key, name, contact, password: hash(password),
    lang: localStorage.getItem('vm_lang') || 'en', prep: null, org,
    quota: { mcq: FREE_MCQ, interview: FREE_INTERVIEW }, createdAt: Date.now(), ...(invitedBy ? { invitedBy } : {}),
  };
  if (cloudEnabled) { // real account: the password goes to Supabase Auth, never into our own tables
    const { id: _id, password: _pw, ...profile } = user;
    return cloud.signUp(contact, password, profile);
  }
  write('vm_users', [...users, user]);
  return publicUser(user);
}
export async function signupOrg(form) {
  await delay();
  const users = read('vm_users', []);
  const key = normalize(form.email);
  if (users.some((u) => u.key === key)) throw fail('exists', 'An account with this email already exists.');
  const user = {
    id: uid('o'), role: 'org', key, name: form.contactPerson, contact: form.email, password: hash(form.password),
    orgInfo: { name: form.orgName, phone: form.phone, address: form.address, license: form.license || '', logo: form.logo || '' },
    status: 'pending', createdAt: Date.now(),
  };
  write('vm_users', [...users, user]);
  return publicUser(user);
}
export async function login(identifier, password, otp) {
  await delay();
  if (cloudEnabled) {
    try { return await cloud.signIn(identifier, password); }
    catch (e) { if (e.code !== 'credentials') throw e; /* not a cloud account: fall through to the demo accounts */ }
  }
  await (await import('./seedAccounts')).ensureDemoAccounts(hash, identifier); // 5 showcase accounts, see api/seedAccounts.js
  ensureStaffSeed(hash); // demo staff: admin@prepnest.test / admin123, editor@prepnest.test / editor123
  const user = read('vm_users', []).find((u) => u.key === normalize(identifier));
  if (!user || user.password !== hash(password)) throw fail('credentials', 'Phone, email or password is incorrect.');
  if (user.suspended) throw fail('suspended', 'This account is suspended. Contact support.');
  if (user.twoFactor) { // FR-1.5: second step for organization admins
    if (!otp) throw fail('2fa', 'Enter your verification code.');
    const backup = hash(otp.trim().toUpperCase());
    if (user.twoFactor.backup.includes(backup)) { // each backup code works once
      const next = { ...user.twoFactor, backup: user.twoFactor.backup.filter((x) => x !== backup) };
      return updateUser(user.id, { twoFactor: next });
    }
    if (otp !== OTP_DEMO) throw fail('otp', 'That code is not correct. Check the code and try again.');
  }
  return publicUser(user);
}
/** Turns 2FA on after the code is verified. Returns the one-time backup codes (shown once). */
export async function enableTwoFactor(id, otp) {
  await delay();
  if (otp !== OTP_DEMO) throw fail('otp', 'That code is not correct. Check the code and try again.');
  const codes = Array.from({ length: 5 }, () => Math.random().toString(36).slice(2, 10).toUpperCase().padEnd(8, 'X'));
  const user = await updateUser(id, { twoFactor: { enabledAt: Date.now(), backup: codes.map(hash) } });
  return { user, codes };
}
export async function disableTwoFactor(id, otp) {
  await delay();
  if (otp !== OTP_DEMO) throw fail('otp', 'That code is not correct. Check the code and try again.');
  return updateUser(id, { twoFactor: null });
}
export async function resetPassword(identifier, newPassword) {
  await delay();
  const users = read('vm_users', []);
  const i = users.findIndex((u) => u.key === normalize(identifier));
  if (i < 0) throw fail('missing', 'No account found with this phone or email.');
  users[i].password = hash(newPassword);
  write('vm_users', users);
  return { ok: true };
}
export async function accountExists(identifier) {
  await delay(150);
  return read('vm_users', []).some((u) => u.key === normalize(identifier));
}
const publicUser = ({ password, ...rest }) => rest;
export async function getUser(id) {
  if (isCloudId(id)) return cloud.getProfile(id);
  const u = read('vm_users', []).find((x) => x.id === id);
  return u ? publicUser(u) : null;
}
export async function updateUser(id, patch) {
  if (isCloudId(id)) return cloud.updateProfile(patch);
  const users = read('vm_users', []);
  const i = users.findIndex((u) => u.id === id);
  if (i < 0) throw fail('missing', 'Account not found.');
  users[i] = { ...users[i], ...patch };
  write('vm_users', users);
  return publicUser(users[i]);
}
export async function deleteAccount(id) {
  if (isCloudId(id)) await cloud.deleteAccount();
  write('vm_users', read('vm_users', []).filter((u) => u.id !== id));
  localStorage.removeItem(`vm_results_${id}`);
  localStorage.removeItem(`vm_mistakes_${id}`);
}
export async function joinOrganization(id, code) {
  const r = await validateReferral(code);
  if (!r.valid) throw fail(r.reason, r.reason);
  return updateUser(id, { org: { name: r.org, code: code.trim().toUpperCase(), joinedAt: Date.now() } });
}
export async function leaveOrganization(id) {
  return updateUser(id, { org: null });
}
export async function exportUserData(id) {
  return {
    profile: await getUser(id),
    results: read(`vm_results_${id}`, []),
    mistakes: read(`vm_mistakes_${id}`, []),
    ...(isCloudId(id) ? { interviews: await cloud.listReports(id) } : {}),
  };
}

// ---------- cloud session helpers (used by AuthContext) ----------
export const restoreCloudSession = () => (cloudEnabled ? cloud.restoreSession() : null);
export const cloudSignOut = () => (cloudEnabled ? cloud.signOut() : null);
export const onCloudSignedOut = (cb) => (cloudEnabled ? cloud.onSignedOut(cb) : () => {});

// ---------- MCQ ----------
const shuffle = (a) => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
export const getQuestion = (id) => bank.get(id) || getOrgQuestion(id); // org_<orgId>_<n> ids come from an organization's uploaded sets

/** Questions that match the setup choices. `difficulty` is 'auto' (default), 'easy', 'medium' or 'hard'. `type` is mcq / short / open (only mcq runs in sessions today). */
export function mcqPool({ track, mode, subject, lang, difficulty, type = 'mcq' }) {
  let pool = questions.filter((x) => x.tracks.includes(track) && typeOf(x) === type);
  if (subject && mode === 'topic') pool = pool.filter((x) => x.subject === subject);
  if (lang && lang !== 'both') pool = pool.filter((x) => x.lang === lang);
  if (difficulty && difficulty !== 'auto') pool = pool.filter((x) => x.difficulty === difficulty);
  return pool;
}
export async function createMcqSession(user, { track, mode, count, subject, negative, lang, difficulty = 'auto', type = 'mcq', source = 'bank' }) {
  await delay(200);
  if (available(user, 'mcq') <= 0) throw fail('quota', 'No free MCQ sessions left.');
  if (source === 'org') { // the student's organization's own questions instead of the PrepNest bank
    const own = orgQuestions(orgIdOf(user), 'mcq');
    if (!own.length) throw fail('empty', 'Your organization has not uploaded any MCQ questions yet.');
    const ids = shuffle(own).slice(0, count).map((x) => x.id);
    return startSession(user, { ids, mode, negative: !!negative, label: user.org?.name || null, type: 'mcq' });
  }
  const pool = mcqPool({ track, mode, subject, lang, difficulty, type });
  if (!pool.length) throw fail('empty', 'No questions match these choices. Try another language or topic.');
  // FR-5.1: sets follow the experience level. Questions tagged for another level are left out when enough remain.
  const lv = user.prep?.level;
  const fit = lv ? pool.filter((x) => !x.level || x.level === 'all' || x.level === lv) : pool;
  const usable = fit.length >= Math.min(count, pool.length) ? fit : pool;
  const opts = difficulty === 'auto' ? { readiness: user.prep?.readiness?.level, level: user.prep?.level } : null;
  const ids = pickQuestions(usable, count, opts).map((x) => x.id);
  return startSession(user, { ids, mode, negative: type === 'mcq' && negative, label: subject || null, type });
}
export async function createRetrySession(user, ids) {
  await delay(200);
  if (!ids.length) throw fail('empty', 'Your Mistake Notebook is empty.');
  return startSession(user, { ids: ids.slice(0, 15), mode: 'practice', negative: false, label: 'Mistake retry', retry: true });
}
async function startSession(user, { ids, mode, negative, label, retry, type = 'mcq' }) {
  if (!retry && user.bought?.mcq && !(user.mcqUnlimitedUntil > Date.now()) && user.quota?.mcq > 0) ids = ids.slice(0, 10); // a pack MCQ set is 10 questions
  const session = {
    id: uid('s'), userId: user.id, mode, type, ids, negative: !!negative, label, retry: !!retry,
    answers: {}, marked: [], index: 0, elapsed: 0,
    durationSec: mode === 'exam' ? ids.length * (type === 'mcq' ? 60 : 180) : null, // written answers get 3 minutes each
    status: 'active', createdAt: Date.now(),
  };
  // Retry sessions do not use up a session; they are revision. Otherwise the organization pool is used first (FR-10.6).
  const paid = retry ? null : await charge(user, 'mcq');
  if (paid) session.funding = paid.source;
  write(`vm_session_${session.id}`, session);
  return { session, user: paid?.user || user };
}
export async function getSession(id) { return read(`vm_session_${id}`, null); }
export async function saveSession(session) {
  if (read(`vm_session_${session.id}`, null)?.status !== 'void') write(`vm_session_${session.id}`, session); // an admin may have cancelled it
}

export async function submitSession(session) {
  await delay(300);
  const items = session.ids.map((id) => {
    const q = getQuestion(id);
    const picked = session.answers[id];
    if (isWritten(q)) { // short / open: graded against the rubric (FR-5.5); `picked` holds the learner's text
      const g = gradeWritten(q, picked);
      return { id, type: typeOf(q), picked: picked ?? null, correct: g.correct, skipped: g.verdict === 'skipped', points: g.score / 100, grade: g };
    }
    return { id, type: 'mcq', picked: picked ?? null, correct: picked === q.answer, skipped: picked == null, points: picked === q.answer ? 1 : 0 };
  });
  const correct = items.filter((i) => i.correct).length;
  const wrong = items.filter((i) => !i.correct && !i.skipped).length;
  const skipped = items.length - correct - wrong;
  const wrongMcq = items.filter((i) => i.type === 'mcq' && !i.correct && !i.skipped).length;
  const score = items.reduce((n, i) => n + i.points, 0) - (session.negative ? wrongMcq * 0.25 : 0);
  // split by question type (FR-8.3)
  const byType = {};
  items.forEach((i) => { const b = (byType[i.type] ||= { total: 0, correct: 0, points: 0 }); b.total++; if (i.correct) b.correct++; b.points += i.points; });
  const result = {
    id: session.id, userId: session.userId, mode: session.mode, label: session.label, retry: session.retry,
    total: items.length, correct, wrong, skipped, score: Math.max(Math.round(score * 100) / 100, 0), negative: session.negative, byType,
    timeSec: session.elapsed, items, finishedAt: Date.now(),
  };
  const key = `vm_results_${session.userId}`;
  write(key, [result, ...read(key, [])]);
  // Mistake Notebook: add wrong answers, clear ones now answered correctly
  const mKey = `vm_mistakes_${session.userId}`;
  let notebook = read(mKey, []);
  items.forEach((i) => {
    // FR-5.9: wrong MCQs and low-scoring written answers (under 60/100) both go to the notebook
    if (i.correct) notebook = notebook.filter((x) => x !== i.id);
    else if (!i.skipped && !notebook.includes(i.id)) notebook.push(i.id);
  });
  write(mKey, notebook);
  write(`vm_session_${session.id}`, { ...session, status: 'done' });
  if (isCloudId(session.userId)) { localStorage.setItem(`vm_mcq_dirty_${session.userId}`, '1'); await mcqSync(session.userId, true); }
  return result;
}

// Real (Supabase) accounts keep their MCQ results and Mistake Notebook in the database (tables mcq_results, mcq_mistakes),
// so analytics survives a new device or cleared browser data. localStorage stays as a cache and as the offline queue:
// `vm_mcq_dirty_<id>` means "local changes not saved yet", `vm_mcq_synced_<id>` means the first merge already happened.
let lastMcqSync = 0;
async function mcqSync(userId, force = false) {
  if (!isCloudId(userId)) return;
  if (!force && Date.now() - lastMcqSync < 15000) return;
  const rKey = `vm_results_${userId}`; const mKey = `vm_mistakes_${userId}`;
  const sKey = `vm_mcq_synced_${userId}`; const dKey = `vm_mcq_dirty_${userId}`;
  try {
    const byTime = (a, b) => (b.finishedAt || 0) - (a.finishedAt || 0);
    if (!localStorage.getItem(sKey) || localStorage.getItem(dKey)) {
      // first run on this browser, or unsaved changes: merge what the database has with what this browser has, then save the result
      const [cloudResults, cloudMistakes] = await Promise.all([cloud.listMcqResults(userId), cloud.listMistakes(userId)]);
      const local = read(rKey, []); const have = new Set(local.map((r) => r.id));
      const merged = [...local, ...cloudResults.filter((r) => !have.has(r.id))].sort(byTime);
      const first = !localStorage.getItem(sKey);
      const mistakes = first ? [...new Set([...read(mKey, []), ...cloudMistakes])] : read(mKey, []);
      write(rKey, merged); write(mKey, mistakes);
      await cloud.saveMcqResults(merged.filter((r) => !r.demo));
      await cloud.setMistakes(userId, mistakes);
      localStorage.setItem(sKey, '1'); localStorage.removeItem(dKey);
    } else {
      // up to date: pick up anything done on another device
      const [cloudResults, cloudMistakes] = await Promise.all([cloud.listMcqResults(userId), cloud.listMistakes(userId)]);
      const local = read(rKey, []); const have = new Set(local.map((r) => r.id));
      const extra = cloudResults.filter((r) => !have.has(r.id));
      if (extra.length) write(rKey, [...local, ...extra].sort(byTime));
      write(mKey, cloudMistakes);
    }
    lastMcqSync = Date.now();
  } catch { /* offline or not set up yet: keep working from this browser and try again on the next call */ }
}
export async function listResults(userId) { await mcqSync(userId); return read(`vm_results_${userId}`, []); }
export async function getResult(userId, id) { await mcqSync(userId); return read(`vm_results_${userId}`, []).find((r) => r.id === id) || null; }
export async function getMistakes(userId) { await mcqSync(userId); return read(`vm_mistakes_${userId}`, []).map(getQuestion).filter(Boolean); }
export async function removeMistake(userId, qid) {
  write(`vm_mistakes_${userId}`, read(`vm_mistakes_${userId}`, []).filter((x) => x !== qid));
  if (isCloudId(userId)) { localStorage.setItem(`vm_mcq_dirty_${userId}`, '1'); await mcqSync(userId, true); }
}
export async function reportQuestion(userId, qid, reason, note) {
  await delay(200);
  write('vm_reports', [...read('vm_reports', []), { userId, qid, reason, note, at: Date.now() }]);
  return { ok: true };
}

// Demo-only: stands in for "Continue with Google" (real build: OAuth flow on the backend)
export async function googleSignIn() {
  await delay();
  const users = read('vm_users', []);
  let user = users.find((u) => u.key === 'google.demo@prepnest.test');
  if (!user) {
    user = {
      id: uid('u'), role: 'personal', key: 'google.demo@prepnest.test', name: 'Google Demo', contact: 'google.demo@prepnest.test',
      password: hash(uid('pw')), lang: localStorage.getItem('vm_lang') || 'en', prep: null, org: null,
      quota: { mcq: FREE_MCQ, interview: FREE_INTERVIEW }, createdAt: Date.now(),
    };
    write('vm_users', [...users, user]);
  }
  return publicUser(user);
}

export async function findActiveSession(userId) {
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && k.startsWith('vm_session_')) {
      const s = read(k, null);
      if (s && s.userId === userId && s.status === 'active') return s;
    }
  }
  return null;
}
