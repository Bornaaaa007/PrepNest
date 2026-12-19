// Mock API for the Admin Panel, Batch 2: content catalog, pricing + rules, payments + reports, interview quality, staff.
// Own store (`vm_adm2`) so Batch 1 data is untouched. Keep function names, swap bodies for fetch() later.
import { majors, employers } from '../data/catalog';
import { questions } from '../data/questions';
import { PLANS, PRICE_VERSION } from './part2';
import { ORG_PLANS, TOPUP, confirmBankOrder } from './part4';
import { COIN_RULES } from './part3';
import { FREE_MCQ, FREE_INTERVIEW, UNLOCK_MCQ, UNLOCK_INTERVIEW } from './index';
import { addAudit } from './admin';

const delay = (ms = 200) => new Promise((r) => setTimeout(r, ms));
const read = (k, f) => { try { return JSON.parse(localStorage.getItem(k)) ?? f; } catch { return f; } };
const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const uid = (p) => `${p}_${Math.random().toString(36).slice(2, 9)}`;
const hash = (s) => btoa(unescape(encodeURIComponent(s)));
const fail = (code, message) => Object.assign(new Error(message), { code });
const slug = (s) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || uid('x');
const DAY = 864e5;
const KEY = 'vm_adm2';
// built-in defaults, copied before admin changes are overlaid on the shared objects
const BASE = structuredClone({ majors, employers, questions, PLANS, ORG_PLANS, TOPUP, COIN_RULES });
const BASE_QUOTAS = { freeMcq: FREE_MCQ, freeInterview: FREE_INTERVIEW, unlockMcq: UNLOCK_MCQ, unlockInterview: UNLOCK_INTERVIEW };
const rng = (seed) => { let s = seed; return () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296; };
const NON_TECH_SUBJECTS = ['mathematics', 'english', 'mental-ability']; // catalog is CSE / tech only
const act = (x) => ({ ...x, active: x.active !== false });

// =====================================================================
// Seed
// =====================================================================
const defaultConfig = () => structuredClone({
  plans: BASE.PLANS.map((p) => ({ ...p, active: true })),
  orgPlans: BASE.ORG_PLANS.map((p) => ({ ...p, active: true })),
  topup: BASE.TOPUP,
  quotas: BASE_QUOTAS,
  coins: BASE.COIN_RULES,
  priceVersion: PRICE_VERSION,
});
const NAMES = ['Rahim Uddin', 'Nusrat Jahan', 'Tanvir Ahmed', 'Sadia Islam', 'Mahmudul Hasan', 'Farhana Akter', 'Imran Hossain', 'Sabbir Khan', 'Tasnim Sultana', 'Arif Chowdhury'];
const METHODS = ['bkash', 'nagad', 'rocket', 'card', 'bank'];

function seed() {
  const r = rng(7); const now = Date.now();
  const subjects = {};
  BASE.questions.forEach((q) => { (subjects[q.subject] ||= new Set()).add(q.topic); });
  const catalog = {
    majors: BASE.majors.map((m) => act(m)),
    employers: BASE.employers.map((e) => act({ ...e, designations: e.designations.map(act) })),
    subjects: Object.entries(subjects).filter(([name]) => !NON_TECH_SUBJECTS.includes(slug(name))).map(([name, topics]) => ({ id: slug(name), en: name, bn: '', active: true, topics: [...topics].map((t) => ({ id: slug(t), en: t, bn: '', active: true })) })),
  };
  const sale = BASE.PLANS.filter((p) => p.price);
  const orders = Array.from({ length: 30 }, (_, i) => {
    const plan = sale[Math.floor(r() * sale.length)]; const method = METHODS[Math.floor(r() * METHODS.length)];
    let status = 'paid';
    if (i % 9 === 4) status = 'failed'; if (i % 11 === 3) status = 'refund_requested'; if (i === 12) status = 'refunded';
    if (method === 'bank' && i % 2 === 0 && status === 'paid') status = 'pending';
    return { id: `dord_${i + 1}`, userId: `du_${(i % 10) + 1}`, userName: NAMES[i % NAMES.length], planId: plan.id, method, amount: plan.price, status, at: now - Math.floor(r() * 58) * DAY - Math.floor(r() * DAY), demo: true };
  }).sort((a, b) => b.at - a.at);
  const mk = (t, kind, ov, verdict, text = '') => ({ question: { text: t, kind }, scores: { overall: ov, verdict }, text });
  const interviews = [
    ['Tanvir Ahmed', 'Assistant Programmer', 'tech', 82, 5, [mk('Explain REST vs GraphQL.', 'tech', 88, 'correct'), mk('Why this job?', 'hr', 76, 'correct')], { wpm: 128, fillers: 3, alerts: 1 }],
    ['Sadia Islam', 'Senior Officer', 'bank', 31, 1, [mk('What is KYC?', 'tech', 20, 'weak', 'um I think it is know... uh'), mk('Tell me about yourself.', 'hr', 42, 'acceptable')], { wpm: 74, fillers: 18, alerts: 6 }],
    ['Imran Hossain', 'Administration cadre', 'bcs', 18, 2, [mk('Describe a crisis you handled.', 'situational', 0, 'skipped'), mk('Role of a UNO?', 'tech', 0, 'skipped'), mk('Why BCS?', 'hr', 36, 'weak')], { wpm: 0, fillers: 0, alerts: 0 }],
    ['Farhana Akter', 'Officer', 'bank', 86, 2, [mk('Define NPL.', 'tech', 90, 'correct'), mk('Handling an angry customer?', 'situational', 82, 'correct')], { wpm: 140, fillers: 2, alerts: 0 }],
    ['Sabbir Khan', 'Software Engineer', 'tech', 74, null, [mk('Explain indexes in SQL.', 'tech', 72, 'correct'), mk('Team conflict?', 'situational', 70, 'correct')], { wpm: 150, fillers: 7, alerts: 2 }],
    ['Tasnim Sultana', 'Accountant', 'bank', 55, 3, [mk('Debit vs credit?', 'tech', 58, 'acceptable'), mk('Strengths?', 'hr', 54, 'acceptable')], { wpm: 110, fillers: 9, alerts: 3 }],
    ['Arif Chowdhury', 'Assistant Director', 'bank', 29, 1, [mk('Monetary policy tools?', 'tech', 25, 'weak', ''), mk('Where do you see yourself?', 'hr', 0, 'skipped')], { wpm: 60, fillers: 12, alerts: 9 }],
  ].map((x, i) => ({
    id: `dint_${i + 1}`, userName: x[0], designation: x[1], track: x[2], overall: x[3], rating: x[4], answers: x[5], delivery: x[6],
    createdAt: now - (i + 1) * 9 * 3600e3, lang: i % 3 === 0 ? 'bn' : 'en', demo: true,
  }));
  return { v: 1, catalog, config: defaultConfig(), orders, interviews, orderState: {}, reviews: {} };
}
function load() { let s = read(KEY, null); if (!s) { s = seed(); save(s); }
  // drop majors that are no longer in the built-in list from catalogs saved by an earlier version
  if (s.catalog?.subjects?.some((x) => NON_TECH_SUBJECTS.includes(x.id))) { s.catalog.subjects = s.catalog.subjects.filter((x) => !NON_TECH_SUBJECTS.includes(x.id)); save(s); }
  if (s.catalog?.majors?.some((m) => !BASE.majors.some((b) => b.id === m.id))) { s.catalog.majors = s.catalog.majors.filter((m) => BASE.majors.some((b) => b.id === m.id)); save(s); }
  // plans, org plans and coin rules saved by an older build (old prices, old coin costs): replace them with the current defaults
  if (s.config.priceVersion !== PRICE_VERSION) { const d = defaultConfig(); Object.assign(s.config, { plans: d.plans, orgPlans: d.orgPlans, coins: d.coins, priceVersion: PRICE_VERSION }); save(s); }
  return s; }
const save = (s) => { write(KEY, s); window.dispatchEvent(new Event('vm:content')); };
export async function resetAdmin2Demo() { localStorage.removeItem(KEY); load(); }

// =====================================================================
// 1. Content catalog (majors, employers, designations, subjects, topics)
// =====================================================================
const KINDS = { major: 'majors', employer: 'employers', subject: 'subjects' };
export async function listCatalog() { await delay(); return load().catalog; }
const findList = (c, kind, parentId) => {
  if (kind === 'designation') return c.employers.find((e) => e.id === parentId)?.designations;
  if (kind === 'topic') return c.subjects.find((x) => x.id === parentId)?.topics;
  return c[KINDS[kind]];
};
export async function upsertCatalogItem(actor, kind, parentId, item) {
  await delay();
  if (!item.en?.trim()) throw fail('invalid', 'en');
  const s = load(); const list = findList(s.catalog, kind, parentId);
  if (!list) throw fail('missing', 'Parent not found.');
  const i = list.findIndex((x) => x.id === item.id);
  if (i >= 0) { list[i] = { ...list[i], ...item }; addAudit(actor, `catalog.${kind}.edit`, item.id, item.en); }
  else {
    const id = slug(item.en);
    if (list.some((x) => x.id === id)) throw fail('duplicate', 'duplicate');
    list.push({ ...item, id, active: true, ...(kind === 'employer' ? { designations: [] } : {}), ...(kind === 'subject' ? { topics: [] } : {}) });
    addAudit(actor, `catalog.${kind}.add`, id, item.en);
  }
  save(s);
}
export async function setCatalogActive(actor, kind, parentId, id, active) {
  await delay(150);
  const s = load(); const it = findList(s.catalog, kind, parentId)?.find((x) => x.id === id);
  if (!it) throw fail('missing', 'Item not found.');
  it.active = active; addAudit(actor, `catalog.${kind}.${active ? 'restore' : 'archive'}`, id, it.en); save(s);
}

// =====================================================================
// 2. Pricing, plans, quotas, coin and streak rules
// =====================================================================
export async function getConfig() {
  await delay();
  const c = load().config;
  return { ...c, coins: { ...BASE.COIN_RULES, ...c.coins } }; // rules added after the store was created
}
export function validateConfig(section, v) {
  const bad = [];
  const num = (x, min = 0) => x !== '' && x !== null && Number.isFinite(Number(x)) && Number(x) >= min && Number.isInteger(Number(x));
  if (section === 'plans' || section === 'orgPlans') {
    v.forEach((p, i) => { if (!p.en?.trim() || !num(p.price)) bad.push(`${p.id}:price`); ['mcq', 'interview', 'seats', 'days'].forEach((k) => { if (p[k] !== undefined && !num(p[k])) bad.push(`${p.id}:${k}`); }); });
  } else Object.entries(v).forEach(([k, x]) => { if (!num(x)) bad.push(k); });
  if (section === 'coins' && !bad.length && v.maxDaily < v.baseDaily) bad.push('maxDaily');
  if (section === 'coins' && !bad.length && v.streakGoal < 1) bad.push('streakGoal');
  return bad;
}
export async function saveConfig(actor, section, value, summary = '') {
  await delay();
  const bad = validateConfig(section, value);
  if (bad.length) throw fail('invalid', bad.join(','));
  const s = load(); s.config[section] = value; addAudit(actor, `config.${section}`, section, summary); save(s);
}
export async function resetConfig(actor) { await delay(); const s = load(); s.config = defaultConfig(); addAudit(actor, 'config.reset', 'all', 'Defaults restored'); save(s); }

// =====================================================================
// 3. Payments, refunds, revenue and usage
// =====================================================================
const realUsers = () => read('vm_users', []);
export async function listPayments() {
  await delay();
  const s = load(); const users = realUsers();
  const name = (id) => { const u = users.find((x) => x.id === id); return u ? (u.role === 'org' ? u.orgInfo?.name : u.name) : id; };
  const real = read('vm_orders', []).map((o) => ({ ...o, userName: name(o.userId), demo: false }));
  const demo = s.orders.map((o) => ({ ...o, ...(s.orderState[o.id] || {}) }));
  return [...real, ...demo].sort((a, b) => b.at - a.at);
}
export async function decideRefund(actor, order, approve, note = '') {
  await delay();
  const s = load(); const status = approve ? 'refunded' : 'paid';
  if (order.demo) s.orderState[order.id] = { status, refundNote: note };
  else write('vm_orders', read('vm_orders', []).map((o) => (o.id === order.id ? { ...o, status, refundNote: note, refundDenied: !approve } : o)));
  addAudit(actor, approve ? 'payment.refund.approve' : 'payment.refund.deny', order.id, note); save(s);
}
export async function confirmBank(actor, order) {
  await delay();
  const s = load();
  if (order.demo) s.orderState[order.id] = { status: 'paid' }; else await confirmBankOrder(order.id);
  addAudit(actor, 'payment.bank.confirm', order.id); save(s);
}
export function revenueReport(orders, days = 30) {
  const paid = orders.filter((o) => o.status === 'paid');
  const refunded = orders.filter((o) => o.status === 'refunded');
  const sum = (a) => a.reduce((n, o) => n + (o.amount || 0), 0);
  const group = (key) => Object.entries(paid.reduce((m, o) => ({ ...m, [key(o)]: (m[key(o)] || 0) + o.amount }), {})).sort((a, b) => b[1] - a[1]);
  const now = Date.now();
  const series = Array.from({ length: days }, (_, i) => {
    const d = new Date(now - (days - 1 - i) * DAY); d.setHours(0, 0, 0, 0);
    return { label: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }), y: sum(paid.filter((o) => o.at >= d.getTime() && o.at < d.getTime() + DAY)) };
  });
  return {
    gross: sum(paid) + sum(refunded), refunded: sum(refunded), net: sum(paid), orders: orders.length, failed: orders.filter((o) => o.status === 'failed').length,
    pendingRefunds: orders.filter((o) => o.status === 'refund_requested').length, pendingBank: orders.filter((o) => o.status === 'pending').length,
    byMethod: group((o) => o.method), byPlan: group((o) => o.planId), series,
  };
}
export async function usageReport() {
  await delay();
  const r = rng(11); const now = Date.now();
  const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i));
  const realOf = (prefix, field) => keys.filter((k) => k.startsWith(prefix)).flatMap((k) => read(k, [])).map((x) => x[field] || x.at || x.createdAt || now);
  const real = { mcq: realOf('vm_results_', 'finishedAt'), interview: realOf('vm_interviews_', 'finishedAt') };
  const series = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(now - (13 - i) * DAY); d.setHours(0, 0, 0, 0); const t0 = d.getTime();
    const inDay = (a) => a.filter((t) => t >= t0 && t < t0 + DAY).length;
    return { label: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }), mcq: Math.round(20 + r() * 40) + inDay(real.mcq), interview: Math.round(4 + r() * 12) + inDay(real.interview) };
  });
  const tot = (k) => series.reduce((n, d) => n + d[k], 0);
  return { series, totals: { mcq: tot('mcq'), interview: tot('interview') }, realCounts: { mcq: real.mcq.length, interview: real.interview.length } };
}

// =====================================================================
// 4. AI interview quality review
// =====================================================================
export function qualityFlags(r) {
  const f = []; const n = r.answers.length || 1;
  const skipped = r.answers.filter((a) => a.scores.verdict === 'skipped').length;
  if (r.flag) f.push('user_flag'); // report feedback button (FR-6.21)
  if (r.rating && r.rating <= 2) f.push('low_rating');
  if (r.overall < 40) f.push('low_score');
  if (skipped / n >= 0.5) f.push('many_skipped');
  if (r.rating >= 4 && r.overall < 50) f.push('mismatch');
  if (r.overall >= 80 && skipped / n >= 0.4) f.push('inflated');
  if ((r.delivery?.alerts || 0) >= 8) f.push('posture_noise');
  return f;
}
export async function listInterviewReviews() {
  await delay();
  const s = load(); const users = realUsers();
  const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)).filter((k) => k.startsWith('vm_interviews_'));
  const real = keys.flatMap((k) => read(k, [])).map((r) => ({ ...r, userName: users.find((u) => u.id === r.userId)?.name || 'User', demo: false, designation: typeof r.designation === 'object' ? r.designation?.en : r.designation }));
  return [...real, ...s.interviews].map((r) => ({ ...r, flags: qualityFlags(r), review: s.reviews[r.id] || null })).sort((a, b) => b.createdAt - a.createdAt);
}
export async function reviewInterview(actor, id, status, note = '') {
  await delay();
  const s = load(); s.reviews[id] = { status, note, by: actor.name, at: Date.now() };
  addAudit(actor, `interview.${status}`, id, note); save(s);
}

// =====================================================================
// 5. Staff accounts and roles (FR: role-based access for admin and editor staff)
// =====================================================================
export async function listStaff() {
  await delay();
  return realUsers().filter((u) => u.role === 'admin').map(({ password, ...u }) => u);
}
export async function addStaff(actor, { name, email, password, staffRole }) {
  await delay();
  const all = realUsers(); const key = email.trim().toLowerCase();
  if (!name.trim() || !/^\S+@\S+\.\S+$/.test(key)) throw fail('invalid', 'email');
  if (password.length < 8) throw fail('invalid', 'password');
  if (all.some((u) => u.key === key)) throw fail('exists', 'exists');
  all.push({ id: uid('staff'), role: 'admin', staffRole, key, name: name.trim(), contact: key, password: hash(password), createdAt: Date.now() });
  write('vm_users', all); addAudit(actor, 'staff.add', key, staffRole);
}
export async function updateStaff(actor, id, patch) {
  await delay();
  const all = realUsers(); const u = all.find((x) => x.id === id);
  if (!u) throw fail('missing', 'missing');
  if (id === actor.id) throw fail('self', 'self');
  const next = { ...u, ...patch };
  const admins = all.map((x) => (x.id === id ? next : x)).filter((x) => x.role === 'admin' && x.staffRole === 'admin' && !x.suspended);
  if (!admins.length) throw fail('lastadmin', 'lastadmin');
  Object.assign(u, patch); write('vm_users', all);
  addAudit(actor, patch.staffRole ? 'staff.role' : patch.suspended ? 'staff.deactivate' : 'staff.reactivate', u.key, patch.staffRole || '');
}
