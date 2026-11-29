/**
 * Mock API (localStorage). Every function is async and mirrors the REST contract in README.md.
 * To go live: keep the function names, replace each body with a fetch() call.
 * Demo values: OTP is always 123456. Referral codes: DEMO100 (valid), FULL001 (seats full), OLD2020 (expired).
 */
import { questions } from '../data/questions';
import { ensureStaffSeed } from './admin';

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
export const FREE_MCQ = 2;
export const FREE_INTERVIEW = 1;
export const UNLOCK_MCQ = 5;
export const UNLOCK_INTERVIEW = 5;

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
export async function signupPersonal({ name, contact, password, referral }) {
  await delay();
  const users = read('vm_users', []);
  const key = normalize(contact);
  if (users.some((u) => u.key === key)) throw fail('exists', 'An account with this phone or email already exists. Log in instead.');
  let org = null;
  if (referral) {
    const r = await validateReferral(referral);
    if (r.valid) org = { name: r.org, code: referral.trim().toUpperCase(), joinedAt: Date.now() };
  }
  const user = {
    id: uid('u'), role: 'personal', key, name, contact, password: hash(password),
    lang: localStorage.getItem('vm_lang') || 'en', prep: null, org,
    quota: { mcq: FREE_MCQ, interview: FREE_INTERVIEW }, createdAt: Date.now(),
  };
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
    orgInfo: { name: form.orgName, phone: form.phone, address: form.address, license: form.license || '', logoName: form.logoName || '' },
    status: 'pending', createdAt: Date.now(),
  };
  write('vm_users', [...users, user]);
  return publicUser(user);
}
export async function login(identifier, password) {
  await delay();
  ensureStaffSeed(hash); // demo staff: admin@vivamaze.test / admin123, editor@vivamaze.test / editor123
  const user = read('vm_users', []).find((u) => u.key === normalize(identifier));
  if (!user || user.password !== hash(password)) throw fail('credentials', 'Phone, email or password is incorrect.');
  if (user.suspended) throw fail('suspended', 'This account is suspended. Contact support.');
  return publicUser(user);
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
  const u = read('vm_users', []).find((x) => x.id === id);
  return u ? publicUser(u) : null;
}
export async function updateUser(id, patch) {
  const users = read('vm_users', []);
  const i = users.findIndex((u) => u.id === id);
  if (i < 0) throw fail('missing', 'Account not found.');
  users[i] = { ...users[i], ...patch };
  write('vm_users', users);
  return publicUser(users[i]);
}
export async function deleteAccount(id) {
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
  };
}

// ---------- MCQ ----------
const shuffle = (a) => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
export const getQuestion = (id) => questions.find((x) => x.id === id);

export async function createMcqSession(user, { track, mode, count, subject, negative, lang }) {
  await delay(200);
  if (user.quota.mcq <= 0) throw fail('quota', 'No free MCQ sessions left.');
  let pool = questions.filter((x) => x.tracks.includes(track));
  if (subject && mode === 'topic') pool = pool.filter((x) => x.subject === subject);
  if (lang && lang !== 'both') pool = pool.filter((x) => x.lang === lang);
  if (!pool.length) throw fail('empty', 'No questions match these choices. Try another language or topic.');
  const ids = shuffle(pool).slice(0, count).map((x) => x.id);
  return startSession(user, { ids, mode, negative, label: subject || null });
}
export async function createRetrySession(user, ids) {
  await delay(200);
  if (!ids.length) throw fail('empty', 'Your Mistake Notebook is empty.');
  return startSession(user, { ids: ids.slice(0, 15), mode: 'practice', negative: false, label: 'Mistake retry', retry: true });
}
async function startSession(user, { ids, mode, negative, label, retry }) {
  const session = {
    id: uid('s'), userId: user.id, mode, ids, negative: !!negative, label, retry: !!retry,
    answers: {}, marked: [], index: 0, elapsed: 0,
    durationSec: mode === 'exam' ? ids.length * 60 : null, status: 'active', createdAt: Date.now(),
  };
  write(`vm_session_${session.id}`, session);
  // Retry sessions do not use up a free session; they are revision.
  const updatedUser = retry ? user : await updateUser(user.id, { quota: { ...user.quota, mcq: user.quota.mcq - 1 } });
  return { session, user: updatedUser };
}
export async function getSession(id) { return read(`vm_session_${id}`, null); }
export async function saveSession(session) { write(`vm_session_${session.id}`, session); }

export async function submitSession(session) {
  await delay(300);
  const items = session.ids.map((id) => {
    const q = getQuestion(id);
    const picked = session.answers[id];
    return { id, picked: picked ?? null, correct: picked === q.answer, skipped: picked == null };
  });
  const correct = items.filter((i) => i.correct).length;
  const wrong = items.filter((i) => !i.correct && !i.skipped).length;
  const skipped = items.length - correct - wrong;
  const score = correct - (session.negative ? wrong * 0.25 : 0);
  const result = {
    id: session.id, userId: session.userId, mode: session.mode, label: session.label, retry: session.retry,
    total: items.length, correct, wrong, skipped, score: Math.max(score, 0), negative: session.negative,
    timeSec: session.elapsed, items, finishedAt: Date.now(),
  };
  const key = `vm_results_${session.userId}`;
  write(key, [result, ...read(key, [])]);
  // Mistake Notebook: add wrong answers, clear ones now answered correctly
  const mKey = `vm_mistakes_${session.userId}`;
  let notebook = read(mKey, []);
  items.forEach((i) => {
    if (i.correct) notebook = notebook.filter((x) => x !== i.id);
    else if (!i.skipped && !notebook.includes(i.id)) notebook.push(i.id);
  });
  write(mKey, notebook);
  write(`vm_session_${session.id}`, { ...session, status: 'done' });
  return result;
}
export async function listResults(userId) { return read(`vm_results_${userId}`, []); }
export async function getResult(userId, id) { return read(`vm_results_${userId}`, []).find((r) => r.id === id) || null; }
export async function getMistakes(userId) { return read(`vm_mistakes_${userId}`, []).map(getQuestion).filter(Boolean); }
export async function removeMistake(userId, qid) {
  write(`vm_mistakes_${userId}`, read(`vm_mistakes_${userId}`, []).filter((x) => x !== qid));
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
  let user = users.find((u) => u.key === 'google.demo@vivamaze.test');
  if (!user) {
    user = {
      id: uid('u'), role: 'personal', key: 'google.demo@vivamaze.test', name: 'Google Demo', contact: 'google.demo@vivamaze.test',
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
