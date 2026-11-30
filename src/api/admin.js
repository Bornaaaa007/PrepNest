// Mock API for the Admin Panel (Batch 1: users, organizations, question bank, flagged questions, audit log).
// Same rule as the other api files: keep function names, swap bodies for fetch() calls later.
// Demo data lives in localStorage key `vm_adm`; real sign-ups from `vm_users` are merged in so you can moderate them too.
import { questions } from '../data/questions';

const delay = (ms = 200) => new Promise((r) => setTimeout(r, ms));
const read = (k, f) => { try { return JSON.parse(localStorage.getItem(k)) ?? f; } catch { return f; } };
const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const uid = (p) => `${p}_${Math.random().toString(36).slice(2, 9)}`;
const fail = (code, message) => Object.assign(new Error(message), { code });
const DAY = 864e5;
const KEY = 'vm_adm';
const baseQuestions = structuredClone(questions); // built-in bank, before admin changes are overlaid

// ---------- demo staff accounts (seeded into vm_users on first login attempt) ----------
export const STAFF_DEMO = [
  { id: 'staff_admin', key: 'admin@vivamaze.test', name: 'Platform Admin', contact: 'admin@vivamaze.test', pw: 'admin123', staffRole: 'admin' },
  { id: 'staff_editor', key: 'editor@vivamaze.test', name: 'Content Editor', contact: 'editor@vivamaze.test', pw: 'editor123', staffRole: 'editor' },
];
export function ensureStaffSeed(hash) {
  const users = read('vm_users', []);
  let changed = false;
  STAFF_DEMO.forEach((s) => {
    if (!users.some((u) => u.id === s.id)) {
      users.push({ id: s.id, role: 'admin', staffRole: s.staffRole, key: s.key, name: s.name, contact: s.contact, password: hash(s.pw), createdAt: Date.now() });
      changed = true;
    }
  });
  if (changed) write('vm_users', users);
}

// ---------- seed ----------
const rng = (seed) => { let s = seed; return () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296; };
const NAMES = ['Rahim Uddin', 'Nusrat Jahan', 'Tanvir Ahmed', 'Sadia Islam', 'Mahmudul Hasan', 'Farhana Akter', 'Imran Hossain', 'Mitu Rani Das', 'Sabbir Khan', 'Tasnim Sultana', 'Arif Chowdhury', 'Jannatul Ferdous', 'Rafiq Mia', 'Shirin Akter', 'Nayeem Sarker', 'Lamia Parvin', 'Habibur Rahman', 'Anika Tabassum', 'Fahim Reza', 'Mou Khatun', 'Zahid Hasan', 'Ritu Barua'];
const ORG_SEED = [
  ['Dhaka Job Prep Academy', 'Kamal Hossain', 'approved', 120], ['Motijheel Coaching Hub', 'Selina Akter', 'approved', 60],
  ['Chattogram BCS Circle', 'Anwar Karim', 'pending', 0], ['Sylhet Career Point', 'Mizanur Rahman', 'pending', 0],
  ['Old Batch Institute', 'Delwar Hossain', 'suspended', 40], ['Quick Fix Coaching', 'Rubel Mia', 'rejected', 0],
];
const PENDING_Q = [
  ['Banking', 'Basics', 'easy', 'en', 'Which document is the primary identity proof usually required to open a bank account in Bangladesh?', ['Trade licence', 'National ID card', 'Utility bill', 'Student card'], 1, 'The NID is the standard primary identity document for KYC.'],
  ['Computer Science', 'Databases', 'medium', 'en', 'Which SQL clause is used to filter groups after aggregation?', ['WHERE', 'GROUP BY', 'HAVING', 'ORDER BY'], 2, 'HAVING filters groups; WHERE filters rows before grouping.'],
  ['Bangladesh Affairs', 'Liberation War', 'medium', 'bn', 'মুজিবনগর সরকার শপথ গ্রহণ করে কবে?', ['২৬ মার্চ ১৯৭১', '১০ এপ্রিল ১৯৭১', '১৭ এপ্রিল ১৯৭১', '১৬ ডিসেম্বর ১৯৭১'], 2, '১৭ এপ্রিল ১৯৭১ মেহেরপুরের বৈদ্যনাথতলায় শপথ অনুষ্ঠিত হয়।'],
  ['Accounting', 'Basics', 'easy', 'en', 'The accounting equation is', ['Assets = Liabilities + Equity', 'Assets = Revenue - Expenses', 'Equity = Assets + Liabilities', 'Liabilities = Assets + Equity'], 0, 'Every asset is financed by liabilities or owner equity.'],
  ['English', 'Grammar', 'medium', 'en', 'Choose the correct sentence.', ['Neither of them are ready.', 'Neither of them is ready.', 'Neither of them were ready.', 'Neither of them be ready.'], 1, '"Neither" takes a singular verb.'],
  ['Mathematics', 'Ratio', 'hard', 'en', 'If A:B = 2:3 and B:C = 4:5, then A:C is', ['8:15', '2:5', '6:10', '3:5'], 0, 'A:B:C = 8:12:15, so A:C = 8:15.'],
];
const REASONS = ['wrong_answer', 'unclear', 'typo', 'outdated'];

function seed() {
  const r = rng(42); const now = Date.now();
  const users = NAMES.map((n, i) => ({
    id: `du_${i + 1}`, name: n, contact: `${n.split(' ')[0].toLowerCase()}${i + 1}@example.com`, track: ['bcs', 'bank', 'tech'][i % 3],
    createdAt: now - Math.floor(r() * 28) * DAY - Math.floor(r() * DAY), quota: { mcq: Math.floor(r() * 8), interview: Math.floor(r() * 3) },
    sessions: Math.floor(r() * 24), org: i % 4 === 0 ? ORG_SEED[i % 2][0] : null, suspended: i === 7, demo: true,
  }));
  const orgs = ORG_SEED.map(([name, person, status, seats], i) => ({
    id: `do_${i + 1}`, name, contactPerson: person, email: `info@${name.toLowerCase().replace(/[^a-z]+/g, '')}.example`, phone: `01711-0000${i + 10}`,
    license: i % 3 === 2 ? '' : `TL-${2020 + i}-${1000 + i * 37}`, address: ['Dhaka', 'Dhaka', 'Chattogram', 'Sylhet', 'Dhaka', 'Rajshahi'][i],
    status, seats, createdAt: now - (i + 1) * 3 * DAY, demo: true,
  }));
  const questions = baseQuestions.map((q, i) => ({
    ...q, employer: q.tracks.length === 3 ? 'General' : q.tracks[0].toUpperCase(), designation: '', year: 2019 + (i % 7), status: i === 4 ? 'archived' : 'approved', updatedAt: now - i * DAY, by: 'seed',
  }));
  PENDING_Q.forEach((p, i) => questions.push({
    id: `qp_${i + 1}`, tracks: i === 0 ? ['bank'] : i === 1 ? ['tech'] : ['bcs', 'bank'], subject: p[0], topic: p[1], difficulty: p[2], lang: p[3], text: p[4], options: p[5], answer: p[6], explanation: p[7],
    source: 'Editor draft', employer: i === 0 ? 'Bangladesh Bank' : 'General', designation: '', year: 2025, status: 'pending', updatedAt: now - i * 3600e3, by: 'Content Editor',
  }));
  const flagged = ['q05', 'q07', 'q13', 'q10', 'q03', 'q12', 'q08'];
  const flags = flagged.map((qid, i) => ({
    key: `df_${i + 1}`, qid, reason: REASONS[i % 4], note: ['I think the answer should be 250.', 'Option B and C look the same.', 'Spelling mistake in option A.', 'This fact changed in 2024.', '', 'Needs a source.', 'Duplicate of another question.'][i],
    userName: NAMES[(i * 3) % NAMES.length], at: now - (i + 1) * 5 * 3600e3, status: i === 5 ? 'resolved' : i === 6 ? 'dismissed' : 'open', demo: true,
  }));
  const audit = [{ id: uid('a'), at: now - 2 * DAY, actor: 'system', role: 'system', action: 'seed', target: 'demo data', detail: 'Demo data created' }];
  return { v: 1, users, orgs, questions, flags, flagState: {}, audit };
}
function load() { let s = read(KEY, null); if (!s) { s = seed(); save(s); } return s; }
const save = (s) => { write(KEY, s); window.dispatchEvent(new Event('vm:content')); };
export async function resetAdminDemo() { localStorage.removeItem(KEY); load(); }

function logAudit(s, actor, action, target, detail = '') {
  s.audit.unshift({ id: uid('a'), at: Date.now(), actor: actor?.name || 'unknown', role: actor?.staffRole || 'admin', action, target, detail });
  s.audit = s.audit.slice(0, 300);
}
/** Used by admin2.js so every admin action lands in the same audit log. */
export function addAudit(actor, action, target, detail = '') { const s = load(); logAudit(s, actor, action, target, detail); save(s); }
export async function listAudit() { await delay(120); return load().audit; }

// ---------- users ----------
const realUsers = () => read('vm_users', []);
export async function listUsers() {
  await delay();
  const s = load();
  const real = realUsers().filter((u) => u.role === 'personal').map((u) => ({
    id: u.id, name: u.name, contact: u.contact, track: u.prep?.track || '-', createdAt: u.createdAt, quota: u.quota || { mcq: 0, interview: 0 },
    sessions: read(`vm_results_${u.id}`, []).length, org: u.org?.name || null, suspended: !!u.suspended, demo: false,
  }));
  return [...real, ...s.users].sort((a, b) => b.createdAt - a.createdAt);
}
export async function setUserSuspended(actor, id, suspended, reason = '') {
  await delay();
  const s = load();
  const du = s.users.find((u) => u.id === id);
  if (du) du.suspended = suspended;
  else { const all = realUsers(); const u = all.find((x) => x.id === id); if (!u) throw fail('missing', 'User not found.'); u.suspended = suspended; write('vm_users', all); }
  logAudit(s, actor, suspended ? 'user.suspend' : 'user.reactivate', id, reason); save(s);
}
export async function adjustQuota(actor, id, { mcq, interview }, reason = '') {
  await delay();
  const s = load();
  const du = s.users.find((u) => u.id === id);
  if (du) du.quota = { mcq, interview };
  else { const all = realUsers(); const u = all.find((x) => x.id === id); if (!u) throw fail('missing', 'User not found.'); u.quota = { mcq, interview }; write('vm_users', all); }
  logAudit(s, actor, 'user.quota', id, `MCQ ${mcq}, interview ${interview}${reason ? ` - ${reason}` : ''}`); save(s);
}

// ---------- organizations ----------
export async function listOrgs() {
  await delay();
  const s = load(); const users = realUsers();
  const real = users.filter((u) => u.role === 'org').map((u) => ({
    id: u.id, name: u.orgInfo?.name, contactPerson: u.name, email: u.contact, phone: u.orgInfo?.phone, license: u.orgInfo?.license || '', logo: u.orgInfo?.logo || '', address: u.orgInfo?.address || '',
    status: u.status || 'pending', seats: 0, students: users.filter((x) => x.org?.name === u.orgInfo?.name).length, createdAt: u.createdAt, demo: false,
  }));
  const demo = s.orgs.map((o) => ({ ...o, students: s.users.filter((x) => x.org === o.name).length }));
  return [...real, ...demo].sort((a, b) => b.createdAt - a.createdAt);
}
export async function setOrgStatus(actor, id, status, reason = '') {
  await delay();
  const s = load();
  const d = s.orgs.find((o) => o.id === id);
  if (d) d.status = status;
  else {
    const all = realUsers(); const u = all.find((x) => x.id === id); if (!u) throw fail('missing', 'Organization not found.');
    u.status = status; u.suspended = status === 'suspended' || status === 'rejected'; write('vm_users', all);
  }
  logAudit(s, actor, `org.${status}`, id, reason); save(s);
}

// ---------- question bank ----------
export const DIFFS = ['easy', 'medium', 'hard'];
export const TRACKS = ['bcs', 'bank', 'tech'];
export function validateQuestion(q) {
  const e = [];
  if (!q.subject?.trim()) e.push('subject');
  if (!q.text || q.text.trim().length < 10) e.push('text');
  const opts = (q.options || []).map((o) => String(o).trim());
  if (opts.length !== 4 || opts.some((o) => !o)) e.push('options');
  else if (new Set(opts.map((o) => o.toLowerCase())).size < 4) e.push('duplicate');
  if (!(q.answer >= 0 && q.answer <= 3)) e.push('answer');
  if (!DIFFS.includes(q.difficulty)) e.push('difficulty');
  if (!['en', 'bn'].includes(q.lang)) e.push('lang');
  if (!q.tracks?.length) e.push('tracks');
  return e;
}
export async function listQuestions() { await delay(); return load().questions; }
export async function saveQuestion(actor, q) {
  await delay();
  const errs = validateQuestion(q);
  if (errs.length) throw fail('invalid', errs.join(','));
  const s = load();
  const i = s.questions.findIndex((x) => x.id === q.id);
  const rec = { ...q, updatedAt: Date.now(), by: actor.name };
  if (i >= 0) { s.questions[i] = { ...s.questions[i], ...rec }; logAudit(s, actor, 'question.edit', q.id, q.text.slice(0, 60)); }
  else { rec.id = uid('qa'); rec.status = 'pending'; s.questions.unshift(rec); logAudit(s, actor, 'question.add', rec.id, q.text.slice(0, 60)); }
  save(s); return rec;
}
export async function setQuestionStatus(actor, ids, status) {
  await delay();
  const s = load(); const set = new Set(ids);
  s.questions.forEach((q) => { if (set.has(q.id)) { q.status = status; q.updatedAt = Date.now(); } });
  logAudit(s, actor, `question.${status}`, ids.length === 1 ? ids[0] : `${ids.length} questions`); save(s);
}

// CSV import. Columns: subject,topic,difficulty,lang,text,optionA,optionB,optionC,optionD,answer,explanation,employer,designation,year,source,tracks
export const CSV_HEADER = ['subject', 'topic', 'difficulty', 'lang', 'text', 'optionA', 'optionB', 'optionC', 'optionD', 'answer', 'explanation', 'employer', 'designation', 'year', 'source', 'tracks'];
export const CSV_SAMPLE = [CSV_HEADER, ['Banking', 'Basics', 'easy', 'en', 'What does ATM stand for?', 'Automated Teller Machine', 'Auto Transfer Money', 'Account Teller Method', 'Anywhere Time Money', 'A', 'ATM means Automated Teller Machine.', 'Bangladesh Bank', 'Officer', '2025', 'Own', 'bank']];
export function parseCsv(text) {
  const rows = []; let row = []; let cur = ''; let q = false;
  const clean = text.replace(/^\ufeff/, '');
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (q) { if (c === '"') { if (clean[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && clean[i + 1] === '\n') i++; row.push(cur); cur = ''; if (row.some((x) => x.trim())) rows.push(row); row = []; }
    else cur += c;
  }
  row.push(cur); if (row.some((x) => x.trim())) rows.push(row);
  return rows;
}
export function csvToQuestions(matrix) {
  if (!matrix.length) return [];
  const head = matrix[0].map((h) => h.trim());
  return matrix.slice(1).map((cells, n) => {
    const g = (k) => (cells[head.indexOf(k)] ?? '').trim();
    const letter = g('answer').toUpperCase();
    const q = {
      subject: g('subject'), topic: g('topic'), difficulty: g('difficulty').toLowerCase(), lang: g('lang').toLowerCase(), text: g('text'),
      options: ['optionA', 'optionB', 'optionC', 'optionD'].map(g), answer: 'ABCD'.indexOf(letter), explanation: g('explanation'),
      employer: g('employer') || 'General', designation: g('designation'), year: Number(g('year')) || new Date().getFullYear(), source: g('source') || 'File import',
      tracks: (g('tracks') || 'bcs,bank,tech').toLowerCase().split(/[,;| ]+/).filter((x) => TRACKS.includes(x)),
    };
    return { row: n + 2, q, errors: validateQuestion(q) };
  });
}
export async function importQuestions(actor, items) {
  await delay(400);
  const s = load();
  const fresh = items.map((q) => ({ ...q, id: uid('qa'), status: 'pending', updatedAt: Date.now(), by: actor.name }));
  s.questions.unshift(...fresh);
  logAudit(s, actor, 'question.import', `${fresh.length} questions`, 'File import (pending approval)'); save(s);
  return fresh.length;
}

// ---------- flagged questions ----------
export async function listFlags() {
  await delay();
  const s = load();
  const real = read('vm_reports', []).map((r) => ({ key: `r_${r.at}_${r.qid}`, qid: r.qid, reason: r.reason, note: r.note || '', userName: 'User', at: r.at, status: 'open', demo: false }));
  const flags = [...real, ...s.flags].map((f) => ({ ...f, ...(s.flagState[f.key] || {}) }));
  const qs = Object.fromEntries(s.questions.map((q) => [q.id, q]));
  return flags.map((f) => ({ ...f, question: qs[f.qid] || null })).sort((a, b) => b.at - a.at);
}
export async function resolveFlag(actor, key, status, note = '') {
  await delay();
  const s = load();
  const d = s.flags.find((f) => f.key === key);
  if (d) { d.status = status; d.resolution = note; } else s.flagState[key] = { status, resolution: note };
  logAudit(s, actor, `flag.${status}`, key, note); save(s);
}

// ---------- overview ----------
export async function getAdminStats() {
  await delay();
  const s = load(); const users = await listUsers(); const orgs = await listOrgs(); const flags = await listFlags();
  const now = Date.now();
  const days = Array.from({ length: 14 }, (_, i) => {
    const start = new Date(now - (13 - i) * DAY); start.setHours(0, 0, 0, 0);
    const n = users.filter((u) => u.createdAt >= start.getTime() && u.createdAt < start.getTime() + DAY).length;
    return { label: start.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }), y: n };
  });
  return {
    users: users.length, activeUsers: users.filter((u) => !u.suspended).length, newWeek: users.filter((u) => u.createdAt > now - 7 * DAY).length,
    orgs: orgs.length, pendingOrgs: orgs.filter((o) => o.status === 'pending').length,
    approvedQ: s.questions.filter((q) => q.status === 'approved').length, pendingQ: s.questions.filter((q) => q.status === 'pending').length,
    openFlags: flags.filter((f) => f.status === 'open').length, signups: days, audit: s.audit.slice(0, 6),
  };
}
