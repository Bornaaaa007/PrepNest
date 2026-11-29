// Mock API for the Admin Panel: referral codes and learner sessions (section 4.12).
import { getUser, updateUser } from './index';
import { refundPatch } from './quota';
import { addAudit } from './admin';

const delay = (ms = 200) => new Promise((r) => setTimeout(r, ms));
const read = (k, f) => { try { return JSON.parse(localStorage.getItem(k)) ?? f; } catch { return f; } };
const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const fail = (code, message) => Object.assign(new Error(message), { code });
const DAY = 864e5;
const KEY = 'vm_adm3';
const load = () => read(KEY, { codeState: {}, voided: {} });

// ---------- referral codes ----------
const demoCodes = () => {
  const now = Date.now();
  return [
    { code: 'DEMO100', orgName: 'Dhaka Job Prep Academy', limit: 100, used: 41, active: true, createdAt: now - 40 * DAY, expiresAt: now + 50 * DAY },
    { code: 'FULL001', orgName: 'Motijheel Coaching Hub', limit: 60, used: 60, active: true, createdAt: now - 25 * DAY, expiresAt: now + 20 * DAY },
    { code: 'OLD2020', orgName: 'Old Batch Institute', limit: 40, used: 33, active: true, createdAt: now - 400 * DAY, expiresAt: now - 30 * DAY },
  ].map((c) => ({ ...c, demo: true }));
};
const codeStatus = (c) => (!c.active ? 'inactive' : c.expiresAt && c.expiresAt < Date.now() ? 'expired' : c.limit && c.used >= c.limit ? 'full' : 'active');
export async function listAllCodes() {
  await delay();
  const users = read('vm_users', []);
  const state = load().codeState;
  const real = read('vm_codes', []).map((c) => {
    const joined = users.filter((u) => u.org?.code === c.code).map((u) => ({ name: u.name, at: u.org.joinedAt }));
    return { ...c, used: joined.length, joined, demo: false };
  });
  const demo = demoCodes().map((c) => ({ ...c, joined: [], active: state[c.code] ?? c.active }));
  return [...real, ...demo].map((c) => {
    const times = c.joined.map((j) => j.at).sort((a, b) => a - b);
    const suspicious = times.some((x, i) => i >= 2 && x - times[i - 2] < 10 * 60 * 1000); // 3 sign-ups within 10 minutes (FR-2.7)
    return { ...c, suspicious, status: codeStatus(c) };
  });
}
/** Demo note: the three built-in codes change here for the admin view only. */
export async function adminSetCode(actor, row, active, reason = '') {
  await delay();
  if (row.demo) { const s = load(); s.codeState[row.code] = active; write(KEY, s); }
  else write('vm_codes', read('vm_codes', []).map((c) => (c.code === row.code ? { ...c, active } : c)));
  addAudit(actor, active ? 'code.activate' : 'code.deactivate', row.code, reason);
}

// ---------- sessions ----------
const keys = (prefix) => Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)).filter((k) => k.startsWith(prefix));
const demoSessions = () => ['Rahim Uddin', 'Nusrat Jahan', 'Tanvir Ahmed', 'Sadia Islam', 'Imran Hossain', 'Mitu Rani Das', 'Sabbir Khan', 'Arif Chowdhury'].map((name, i) => {
  const type = i % 3 === 0 ? 'interview' : 'mcq';
  const status = i === 2 || i === 6 ? 'active' : 'done';
  return { id: `ds_${i + 1}`, userId: `du_${i + 1}`, userName: name, type, status, score: status === 'done' ? 42 + ((i * 17) % 50) : null, at: Date.now() - i * 7 * 36e5, funding: i % 4 === 0 ? 'org' : 'personal', demo: true };
});
export async function listSessions() {
  await delay();
  const { voided } = load();
  const rows = [];
  read('vm_users', []).filter((u) => u.role === 'personal').forEach((u) => {
    const base = { userId: u.id, userName: u.name, demo: false };
    read(`vm_results_${u.id}`, []).filter((r) => !r.demo).forEach((r) => rows.push({ ...base, id: r.id, type: 'mcq', status: 'done', score: Math.round((r.correct / r.total) * 100), at: r.finishedAt, retry: r.retry, funding: read(`vm_session_${r.id}`, {}).funding }));
    read(`vm_interviews_${u.id}`, []).filter((r) => !r.demo).forEach((r) => rows.push({ ...base, id: r.id, type: 'interview', status: 'done', score: r.overall, at: r.finishedAt, funding: read(`vm_interview_${r.id}`, {}).funding }));
    [['vm_session_', 'mcq'], ['vm_interview_', 'interview']].forEach(([prefix, type]) => keys(prefix).forEach((k) => {
      const x = read(k, null);
      if (x?.userId === u.id && x.status !== 'done') rows.push({ ...base, id: x.id, type, status: x.status, score: null, at: x.createdAt, retry: x.retry, funding: x.funding });
    }));
  });
  return [...rows, ...demoSessions()].map((r) => ({ ...r, refunded: voided[r.id] || null })).sort((a, b) => b.at - a.at);
}
/** Gives the session back to whoever paid for it. An unfinished session is also cancelled. */
export async function refundSession(actor, row, reason) {
  await delay();
  const s = load();
  if (s.voided[row.id]) throw fail('done', 'Already refunded.');
  if (row.retry) throw fail('retry', 'Retry sessions are free.');
  if (!row.demo) {
    const u = await getUser(row.userId);
    if (!u) throw fail('missing', 'User not found.');
    await updateUser(u.id, refundPatch(u, row.type, row.funding));
    const k = `${row.type === 'mcq' ? 'vm_session_' : 'vm_interview_'}${row.id}`;
    const x = read(k, null);
    if (x && x.status === 'active') write(k, { ...x, status: 'void' });
  }
  s.voided[row.id] = { reason, at: Date.now() }; write(KEY, s);
  addAudit(actor, 'session.refund', row.id, reason);
}
