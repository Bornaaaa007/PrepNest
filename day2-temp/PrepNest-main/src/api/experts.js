// Mock API for expert contributors (requirements 4.12 and 5.2): onboarding, agreements, review assignments, attribution.
// Own store (`vm_experts`). Real build: /admin/experts endpoints, e-signature for the agreement, and an expert portal where
// the expert records the review. Here an admin records those steps on the expert's behalf.
import { addAudit, listQuestions, setQuestionStatus } from './admin';

const delay = (ms = 150) => new Promise((r) => setTimeout(r, ms));
const KEY = 'vm_experts';
const read = (k, f) => { try { return JSON.parse(localStorage.getItem(k)) ?? f; } catch { return f; } };
const uid = (p) => `${p}_${Math.random().toString(36).slice(2, 9)}`;
const fail = (code, message) => Object.assign(new Error(message || code), { code });
const DAY = 864e5;

export const AGREEMENT_VERSION = 'v1.0'; // bump when the contributor agreement text changes; older signatures show as outdated
export const AREAS = ['software', 'data', 'networking', 'hr', 'english']; // areas of expertise (managed list later, item 5)

/** Onboarding status is derived: inactive wins; otherwise active only when verified AND the current agreement is signed. */
export const statusOf = (e) => (e.inactive ? 'inactive' : e.verifiedAt && e.agreement?.version === AGREEMENT_VERSION ? 'active' : 'onboarding');
export const isActive = (e) => statusOf(e) === 'active';

function seed() {
  const now = Date.now();
  const mk = (name, email, area, org, extra) => ({ id: uid('x'), name, email, area, org, bio: '', anonymous: false, invitedAt: now - 20 * DAY, verifiedAt: null, agreement: null, inactive: false, demo: true, ...extra });
  const experts = [
      mk('Dr. Nasrin Kabir', 'nasrin.kabir@example.com', 'data', 'BUET (faculty)', { verifiedAt: now - 15 * DAY, agreement: { version: AGREEMENT_VERSION, signedAt: now - 14 * DAY } }),
      mk('Rafiul Alam', 'rafiul.alam@example.com', 'software', 'Senior engineer, Dhaka software firm', { verifiedAt: now - 9 * DAY, agreement: { version: AGREEMENT_VERSION, signedAt: now - 8 * DAY }, anonymous: true }),
      mk('Tahmina Sultana', 'tahmina.s@example.com', 'networking', 'IT manager, telecom operator', { invitedAt: now - 3 * DAY }),
      mk('Shafiq Hasan', 'shafiq.h@example.com', 'hr', 'HR lead', { verifiedAt: now - 40 * DAY, agreement: { version: 'v0.9', signedAt: now - 39 * DAY }, inactive: true }),
  ];
  // one open review so the Review assignments tab is not empty (qp_1 is a pending draft in the admin demo data)
  return { v: 1, experts, assignments: [{ id: uid('r'), qid: 'qp_1', expertId: experts[0].id, at: now - DAY, due: now + 6 * DAY, status: 'open', demo: true }] };
}
function load() { let s = read(KEY, null); if (!s) { s = seed(); localStorage.setItem(KEY, JSON.stringify(s)); } return s; }
const save = (s) => { localStorage.setItem(KEY, JSON.stringify(s)); window.dispatchEvent(new Event('vm:experts')); };
export async function resetExpertsDemo() { localStorage.removeItem(KEY); load(); }

// ---------- experts ----------
export async function listExperts() {
  await delay();
  const s = load();
  return s.experts.map((e) => ({
    ...e, status: statusOf(e),
    openReviews: s.assignments.filter((a) => a.expertId === e.id && a.status === 'open').length,
    reviewed: s.assignments.filter((a) => a.expertId === e.id && a.status === 'done').length,
  }));
}
export function activeExpertsSync() { return load().experts.filter(isActive); }

export function validateExpert(x) {
  const e = [];
  if (!x.name?.trim()) e.push('name');
  if (!/^\S+@\S+\.\S+$/.test(x.email?.trim() || '')) e.push('email');
  if (!AREAS.includes(x.area)) e.push('area');
  return e;
}
export async function inviteExpert(actor, x) {
  await delay();
  const errs = validateExpert(x);
  if (errs.length) throw fail('invalid', errs[0]);
  const s = load();
  if (s.experts.some((e) => e.email.toLowerCase() === x.email.trim().toLowerCase())) throw fail('exists');
  const rec = { id: uid('x'), name: x.name.trim(), email: x.email.trim(), area: x.area, org: x.org?.trim() || '', bio: x.bio?.trim() || '', anonymous: !!x.anonymous, invitedAt: Date.now(), verifiedAt: null, agreement: null, inactive: false };
  s.experts.unshift(rec); save(s);
  addAudit(actor, 'expert.invite', rec.name, rec.email);
  return rec;
}
/** Onboarding steps. patch: { verified: bool } | { signAgreement: true } | { anonymous: bool } | { inactive: bool } | { area, org, bio } */
export async function updateExpert(actor, id, patch) {
  await delay();
  const s = load(); const e = s.experts.find((x) => x.id === id);
  if (!e) throw fail('missing');
  if ('verified' in patch) { e.verifiedAt = patch.verified ? Date.now() : null; addAudit(actor, patch.verified ? 'expert.verify' : 'expert.unverify', e.name); }
  if (patch.signAgreement) { e.agreement = { version: AGREEMENT_VERSION, signedAt: Date.now() }; addAudit(actor, 'expert.agreement', e.name, `Agreement ${AGREEMENT_VERSION} recorded`); }
  if ('anonymous' in patch) { e.anonymous = !!patch.anonymous; addAudit(actor, 'expert.credit', e.name, e.anonymous ? 'Shown as "PrepNest expert"' : 'Name shown'); }
  if ('inactive' in patch) {
    if (patch.inactive && s.assignments.some((a) => a.expertId === id && a.status === 'open')) throw fail('hasopen');
    e.inactive = !!patch.inactive; addAudit(actor, patch.inactive ? 'expert.deactivate' : 'expert.reactivate', e.name);
  }
  ['area', 'org', 'bio'].forEach((k) => { if (k in patch) e[k] = patch[k]; });
  save(s); return e;
}

// ---------- attribution ----------
/** Text shown to learners under a question. Anonymous experts are credited generically. */
export const creditFor = (e) => (e ? (e.anonymous ? 'PrepNest expert' : e.name) : '');

// ---------- review assignments ----------
export async function listAssignments() {
  await delay();
  const s = load();
  const qs = Object.fromEntries((await listQuestions()).map((q) => [q.id, q]));
  const ex = Object.fromEntries(s.experts.map((e) => [e.id, e]));
  return s.assignments.map((a) => ({ ...a, question: qs[a.qid] || null, expert: ex[a.expertId] || null })).sort((a, b) => b.at - a.at);
}
export async function assignReview(actor, qids, expertId, due) {
  await delay();
  const s = load(); const e = s.experts.find((x) => x.id === expertId);
  if (!e) throw fail('missing');
  if (!isActive(e)) throw fail('notactive'); // needs verified profile + signed agreement
  const fresh = qids.filter((q) => !s.assignments.some((a) => a.qid === q && a.expertId === expertId && a.status === 'open'));
  if (!fresh.length) throw fail('duplicate');
  fresh.forEach((qid) => s.assignments.unshift({ id: uid('r'), qid, expertId, at: Date.now(), due: due || Date.now() + 7 * DAY, status: 'open' }));
  save(s); addAudit(actor, 'expert.assign', e.name, `${fresh.length} question(s)`);
  return fresh.length;
}
/** decision: 'approve' | 'changes'. Approve also approves the question in the bank. Admin records it for the expert in this demo. */
export async function recordReview(actor, id, decision, note) {
  await delay();
  if (decision === 'changes' && !note?.trim()) throw fail('note');
  const s = load(); const a = s.assignments.find((x) => x.id === id);
  if (!a || a.status !== 'open') throw fail('missing');
  a.status = 'done'; a.decision = decision; a.note = note?.trim() || ''; a.doneAt = Date.now();
  save(s);
  const e = s.experts.find((x) => x.id === a.expertId);
  addAudit(actor, `expert.review.${decision}`, a.qid, `${e?.name || ''}${a.note ? `: ${a.note}` : ''}`);
  if (decision === 'approve') await setQuestionStatus(actor, [a.qid], 'approved');
  return a;
}
export async function cancelAssignment(actor, id) {
  await delay();
  const s = load(); const a = s.assignments.find((x) => x.id === id);
  if (!a || a.status !== 'open') throw fail('missing');
  s.assignments = s.assignments.filter((x) => x.id !== id); save(s);
  addAudit(actor, 'expert.unassign', a.qid);
}
