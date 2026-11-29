// Mock API for Part 2 (payments, organization portal). Same rules as api/index.js:
// keep the function names, swap the bodies for fetch() calls when the backend exists.
import { getUser, updateUser, listResults } from './index';

const delay = (ms = 250) => new Promise((r) => setTimeout(r, ms));
const read = (k, f) => { try { return JSON.parse(localStorage.getItem(k)) ?? f; } catch { return f; } };
const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const uid = (p) => `${p}_${Math.random().toString(36).slice(2, 9)}`;
const fail = (code, message) => Object.assign(new Error(message), { code });

// ---------- plans (PLACEHOLDER prices: admins should set these in the real system) ----------
export const PLANS = [
  { id: 'pack-starter', en: 'Starter pack', bn: 'স্টার্টার প্যাক', mcq: 5, interview: 1, price: 100 },
  { id: 'pack-prep', en: 'Prep pack', bn: 'প্রস্তুতি প্যাক', mcq: 15, interview: 3, price: 250 },
  { id: 'monthly', en: 'Monthly plan', bn: 'মাসিক প্ল্যান', mcq: 40, interview: 8, price: 500 },
  { id: 'ielts-pack', en: 'IELTS pack', bn: 'আইইএলটিএস প্যাক', mcq: 0, interview: 0, ielts: 5, price: 300 },
];
export const METHODS = ['bkash', 'nagad', 'rocket', 'card', 'bank'];

/** Demo rules: an account/card number ending in 0000 is declined. Bank transfer stays "pending". */
export async function payForPlan(user, planId, method, { account = '' } = {}) {
  await delay(1200);
  const plan = PLANS.find((p) => p.id === planId);
  if (!plan) throw fail('plan', 'Plan not found.');
  if (account.endsWith('0000')) { // failed attempts are kept so they show in the billing history (FR-10.4)
    write('vm_orders', [{ id: uid('ord'), userId: user.id, planId, method, amount: plan.price, status: 'failed', at: Date.now() }, ...read('vm_orders', [])]);
    throw fail('declined', 'declined');
  }
  const pending = method === 'bank';
  const order = { id: uid('ord'), userId: user.id, planId, method, amount: plan.price, mcq: plan.mcq, interview: plan.interview, ielts: plan.ielts || 0, status: pending ? 'pending' : 'paid', at: Date.now(), expiresAt: planId === 'monthly' ? Date.now() + 30 * 864e5 : null };
  write('vm_orders', [order, ...read('vm_orders', [])]);
  const updated = pending ? user : await updateUser(user.id, { quota: { mcq: user.quota.mcq + plan.mcq, interview: user.quota.interview + plan.interview }, ...(plan.ielts ? { ieltsQuota: (user.ieltsQuota ?? 3) + plan.ielts } : {}) });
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