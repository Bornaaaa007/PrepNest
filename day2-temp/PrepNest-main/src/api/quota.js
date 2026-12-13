// Session quota logic (FR-10.6): an organization student spends the organization allowance first, then personal sessions.
// Demo: computed in the browser. Real build: the server must enforce this.
const read = (k, f) => { try { return JSON.parse(localStorage.getItem(k)) ?? f; } catch { return f; } };

// TESTING ONLY: unlimited mock interviews until payments are added. Set to false to restore the limit.
const UNLIMITED_INTERVIEWS = true;
const unlimited = (kind) => UNLIMITED_INTERVIEWS && kind === 'interview';

/** The student's organization allowance, or null if no active plan or seat covers them. */
export function orgAllowance(user) {
  if (!user?.org) return null;
  const codes = read('vm_codes', []);
  const code = codes.find((c) => c.code === user.org.code);
  if (!code) return null;
  const plan = read(`vm_orgplan_${code.orgId}`, null);
  const users = read('vm_users', []);
  if (!plan || plan.expiresAt < Date.now() || users.find((u) => u.id === code.orgId)?.suspended) return null;
  // seats go to students in joining order
  const mine = new Set(codes.filter((c) => c.orgId === code.orgId).map((c) => c.code));
  const seat = users.filter((u) => u.org && mine.has(u.org.code)).sort((a, b) => a.org.joinedAt - b.org.joinedAt).findIndex((u) => u.id === user.id);
  if (seat < 0 || seat >= plan.seats) return null;
  const key = `${code.orgId}:${plan.startedAt}`; // usage restarts when the plan is renewed
  const used = user.orgUsage?.key === key ? user.orgUsage : { key, mcq: 0, interview: 0 };
  return { used, name: user.org.name, expiresAt: plan.expiresAt, mcq: Math.max(plan.mcqPer - used.mcq, 0), interview: Math.max(plan.interviewsPer - used.interview, 0) };
}

/** Sessions the user can start now. kind = 'mcq' | 'interview' */
export const available = (user, kind) => (unlimited(kind) ? 999 : (orgAllowance(user)?.[kind] || 0) + (user.quota?.[kind] || 0));

/** Returns the user patch for using one session, and who paid for it. */
export function spend(user, kind) {
  if (unlimited(kind)) return { source: 'personal', patch: {} }; // nothing is deducted
  const org = orgAllowance(user);
  if (org && org[kind] > 0) {
    if (org[kind] === 1) notifyPoolEmpty(user.id, kind, org);
    return { source: 'org', patch: { orgUsage: { ...org.used, [kind]: org.used[kind] + 1 } } };
  }
  return { source: 'personal', patch: { quota: { ...user.quota, [kind]: user.quota[kind] - 1 } } };
}

/** Returns one session to whoever paid for it (used by the admin panel). */
export function refundPatch(user, kind, source) {
  if (source === 'org' && user.orgUsage) return { orgUsage: { ...user.orgUsage, [kind]: Math.max(user.orgUsage[kind] - 1, 0) } };
  const quota = user.quota || { mcq: 0, interview: 0 };
  return { quota: { ...quota, [kind]: quota[kind] + 1 } };
}

function notifyPoolEmpty(userId, kind, org) {
  const k = `vm_notifs_${userId}`;
  const key = `pool_${kind}_${org.used.key}`;
  const list = read(k, []);
  if (list.some((n) => n.key === key)) return;
  const en = kind === 'mcq' ? 'MCQ' : 'interview';
  const bn = kind === 'mcq' ? 'MCQ' : 'ইন্টারভিউ';
  localStorage.setItem(k, JSON.stringify([{
    id: `n_${Date.now()}`, key, type: 'balance', at: Date.now(), read: false, link: '/pricing',
    title: { en: 'Organization sessions used up', bn: 'প্রতিষ্ঠানের সেশন শেষ' },
    body: { en: `You used your last ${en} session from ${org.name}. Further sessions come from your personal balance.`, bn: `${org.name}-এর শেষ ${bn} সেশনটি ব্যবহার করেছেন। পরের সেশন আপনার ব্যক্তিগত ব্যালেন্স থেকে যাবে।` },
  }, ...list]));
}