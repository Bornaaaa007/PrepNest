// Mock API for Part 2 (payments, organization portal). Same rules as api/index.js:
// keep the function names, swap the bodies for fetch() calls when the backend exists.
import { isCloudId } from '../lib/supabase';
import { serverPurchase } from './wallet';
import { getUser, updateUser, listResults } from './index';

const delay = (ms = 250) => new Promise((r) => setTimeout(r, ms));
const read = (k, f) => { try { return JSON.parse(localStorage.getItem(k)) ?? f; } catch { return f; } };
const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const uid = (p) => `${p}_${Math.random().toString(36).slice(2, 9)}`;
const fail = (code, message) => Object.assign(new Error(message), { code });

// ---------- plans ----------
// aud = who can buy it. interview 1 = one mock interview; mcq 4 = 4 sets of 10 questions.
// Bump when the built-in plans, org plans or coin rules change, so prices saved by an older build are replaced.
export const PRICE_VERSION = 2;
export const PLANS = [
  { id: 'st-1', aud: 'student', en: 'Single course', bn: 'একটি কোর্স', courses: 1, mcq: 0, interview: 0, price: 40 },
  { id: 'st-5', aud: 'student', en: '5 courses', bn: '৫টি কোর্স', courses: 5, mcq: 0, interview: 0, price: 150 },
  { id: 'st-8', aud: 'student', en: '8 courses', bn: '৮টি কোর্স', courses: 8, mcq: 0, interview: 0, price: 220 },
  { id: 'iv-single', aud: 'candidate', en: 'Single pack', bn: 'সিঙ্গেল প্যাক', mcq: 4, interview: 1, coding: 3, price: 50 },
  { id: 'iv-week', aud: 'candidate', en: 'Weekly', bn: 'সাপ্তাহিক', mcq: 0, unlimited: true, days: 7, interview: 5, coding: 5, price: 220 },
  { id: 'iv-month', aud: 'candidate', en: 'Monthly', bn: 'মাসিক', mcq: 0, unlimited: true, days: 30, interview: 12, coding: 10, price: 520 },
];
export const audienceOf = (user) => (user?.kind === 'student' ? 'student' : 'candidate');

/** What a paid order adds to the buyer's account. */
export function grantPatch(user, o) {
  const p = PLANS.find((x) => x.id === o.planId) || {};
  return {
    quota: { ...user.quota, mcq: (user.quota?.mcq || 0) + (o.mcq || 0), interview: (user.quota?.interview || 0) + (o.interview || 0), coding: (user.quota?.coding || 0) + (p.coding || 0) },
    bought: { mcq: (user.bought?.mcq || 0) + (o.mcq || 0), interview: (user.bought?.interview || 0) + (o.interview || 0), coding: (user.bought?.coding || 0) + (p.coding || 0) },
    orders: [{ ...o, status: 'paid' }, ...(user.orders || [])],
    courseCredits: (user.courseCredits || 0) + (p.courses || 0),
    ...(p.unlimited ? { mcqUnlimitedUntil: Math.max(user.mcqUnlimitedUntil || 0, Date.now()) + p.days * 864e5 } : {}),
  };
}
export const METHODS = ['bkash', 'nagad', 'rocket', 'card', 'bank'];

/** Demo rules: an account/card number ending in 0000 is declined. Bank transfer stays "pending". */
export async function payForPlan(user, planId, method, { account = '' } = {}) {
  await delay(1200);
  const plan = PLANS.find((p) => p.id === planId);
  if (!plan || plan.aud !== audienceOf(user)) throw fail('plan', 'Plan not found.');
  if (isCloudId(user.id)) { // the server sets the price and adds the balance
    const o = await serverPurchase(planId, method, account);
    const order = { ...o, mcq: plan.mcq, interview: plan.interview };
    write('vm_orders', [order, ...read('vm_orders', [])]); // local copy for the billing page
    if (o.status === 'failed') throw fail('declined', 'declined');
    return { order, user: await getUser(user.id) };
  }
  if (account.endsWith('0000')) { // failed attempts are kept so they show in the billing history (FR-10.4)
    write('vm_orders', [{ id: uid('ord'), userId: user.id, planId, method, amount: plan.price, status: 'failed', at: Date.now() }, ...read('vm_orders', [])]);
    throw fail('declined', 'declined');
  }
  const pending = method === 'bank';
  const order = { id: uid('ord'), userId: user.id, planId, method, amount: plan.price, mcq: plan.mcq, interview: plan.interview, status: pending ? 'pending' : 'paid', at: Date.now(), expiresAt: plan.days ? Date.now() + plan.days * 864e5 : null };
  write('vm_orders', [order, ...read('vm_orders', [])]);
  const updated = pending ? user : await updateUser(user.id, grantPatch(user, order));
  return { order, user: updated };
}
export async function listOrders(userId) { return read('vm_orders', []).filter((o) => o.userId === userId); }

// ---------- organization portal ----------
export async function approveOrg(orgId) { // demo only: real approval happens in the admin panel
  await delay();
  return updateUser(orgId, { status: 'approved' });
}

export async function getOrgCodes(orgId) {
  const users = read('vm_users', []);
  return read('vm_codes', []).filter((c) => c.orgId === orgId).map((c) => ({ ...c, used: users.filter((u) => u.org?.code === c.code).length }));
}

export async function createCode(orgUser, { limit, expiresAt }) {
  await delay(200);
  const codes = read('vm_codes', []);
  const prefix = (orgUser.orgInfo?.name || 'ORG').replace(/[^a-z]/gi, '').slice(0, 3).toUpperCase().padEnd(3, 'X');
  let code;
  do { code = `${prefix}${Math.random().toString(36).slice(2, 6).toUpperCase()}`; } while (codes.some((c) => c.code === code));
  const entry = { code, orgId: orgUser.id, orgName: orgUser.orgInfo.name, limit: limit || 0, expiresAt: expiresAt || null, active: true, createdAt: Date.now() };
  write('vm_codes', [entry, ...codes]);
  return entry;
}

export async function setCodeActive(code, active) {
  write('vm_codes', read('vm_codes', []).map((c) => (c.code === code ? { ...c, active } : c)));
}

/** Only returns what students consented to share: name, session count, accuracy, last activity. */
export async function listStudents(orgId) {
  const mine = new Set(read('vm_codes', []).filter((c) => c.orgId === orgId).map((c) => c.code));
  const students = read('vm_users', []).filter((u) => u.org && mine.has(u.org.code));
  return Promise.all(students.map(async (u) => {
    const results = (await listResults(u.id)).filter((r) => !r.retry);
    const acc = results.length ? Math.round((results.reduce((a, r) => a + r.correct / r.total, 0) / results.length) * 100) : null;
    return { id: u.id, name: u.name, code: u.org.code, joinedAt: u.org.joinedAt, sessions: results.length, accuracy: acc, lastAt: results[0]?.finishedAt || null };
  }));
}
