// Organization question sets: template columns, CSV reading and per-row validation. No storage and no React here.
// The interview columns are the same as backend/app/data/interview_answer_keywords.csv, so an organization question is
// scored by the same scorer as ours. Keyword syntax: groups split by |, spellings inside a group by ~, wrong claims split by |.

export const INTERVIEW_COLUMNS = ['question_text', 'question_bn', 'model_answer', 'level', 'category', 'skills',
  'core_keywords', 'support_keywords', 'negative_keywords', 'required_core', 'support_cap', 'neg_penalty_each', 'neg_penalty_cap'];
export const MCQ_COLUMNS = ['question', 'option_a', 'option_b', 'option_c', 'option_d', 'answer', 'explanation', 'subject', 'topic', 'difficulty'];

export const INTERVIEW_SAMPLE = [
  ['What is a database index and what is the trade-off of adding one?', 'ডাটাবেস ইনডেক্স কী এবং এটি যোগ করার ট্রেড-অফ কী?',
    'An index is a separate structure that lets the database find rows without scanning the whole table. It speeds up reads but uses extra storage and slows down writes.',
    'junior', 'Databases', 'SQL|Indexing', 'index~indexes~ইনডেক্স | faster lookup~speeds up reads~avoid full table scan | slower writes~write overhead~extra storage', 'b tree~btree | primary key | query performance', 'indexes make writes faster | an index always speeds up every query', '2', '3', '15', '40'],
  ['Explain the difference between a process and a thread.', '', 'A process has its own memory space. Threads live inside a process and share its memory, so they are lighter to create but need synchronization to avoid race conditions.',
    'mid', 'Operating Systems', 'Concurrency', 'process | thread | shared memory~share memory | own memory space~separate memory', 'race condition | synchronization~mutex~lock | context switch', 'threads have separate memory | processes share memory by default', '3', '3', '15', '40'],
];
export const MCQ_SAMPLE = [
  ['Which HTTP status code means "Not Found"?', '200', '301', '404', '500', 'C', '404 means the server could not find the requested resource.', 'Web', 'HTTP', 'easy'],
  ['What is the time complexity of binary search on a sorted array?', 'O(n)', 'O(log n)', 'O(n log n)', 'O(1)', 'B', 'Each step halves the search range.', 'Algorithms', 'Searching', 'medium'],
];

const LEVELS = ['fresher', 'junior', 'mid', 'senior'];
const DIFFS = ['easy', 'medium', 'hard'];
export const MAX_ROWS = 500;
const norm = (h) => String(h ?? '').replace(/^﻿/, '').trim().toLowerCase().replace(/[\s-]+/g, '_');
const ALIASES = { question: 'question_text', question_en: 'question_text', bangla: 'question_bn', question_text_bn: 'question_bn', bn: 'question_bn', skill: 'skills', required: 'required_core', options_a: 'option_a' };

/** Reads CSV text into rows of strings (quotes, doubled quotes, line breaks inside quotes). */
export function parseCsvText(text) {
  const rows = []; let row = []; let cur = ''; let q = false;
  const s = String(text).replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"') { if (s[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(cur); cur = ''; rows.push(row); row = []; }
    else cur += c;
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  return rows;
}

const splitList = (s, sep) => String(s ?? '').split(sep).map((x) => x.trim()).filter(Boolean);
export const coreGroups = (cell) => splitList(cell, '|').map((g) => splitList(g, '~'));
const intIn = (v, lo, hi, d, errs, name) => {
  const s = String(v ?? '').trim();
  if (!s) return d;
  const n = Number(s);
  if (!Number.isInteger(n) || n < lo || n > hi) { errs.push(`${name} must be a whole number from ${lo} to ${hi}`); return d; }
  return n;
};
const tooLong = (errs, name, v, max) => { if (String(v).length > max) errs.push(`${name} is longer than ${max} characters`); };

/**
 * rows = the file as rows of strings (first row = headers, as parseCsvText or readXlsx return).
 * Returns { kind: 'interview' | 'mcq', rows: [{ row, errors, data }], valid, invalid } or { fatal } when the columns are not recognised.
 * `row` is the row number in the spreadsheet (the header is row 1).
 */
export function validateSheet(rows) {
  if (!rows?.length) return { fatal: 'The file is empty.' };
  const head = rows[0].map((h) => { const k = norm(h); return ALIASES[k] || k; });
  const kind = head.includes('option_a') ? 'mcq' : head.includes('core_keywords') ? 'interview' : null;
  if (!kind) return { fatal: 'Columns not recognised. Use the interview template (needs core_keywords) or the MCQ template (needs option_a to option_d).' };
  const need = kind === 'mcq' ? ['question_text', 'option_a', 'option_b', 'answer'] : ['question_text', 'model_answer', 'core_keywords'];
  const missing = need.filter((c) => !head.includes(c));
  if (missing.length) return { fatal: `Missing column${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}.` };
  const body = rows.slice(1);
  if (!body.length) return { fatal: 'The file has a header but no questions.' };
  if (body.length > MAX_ROWS) return { fatal: `At most ${MAX_ROWS} questions per file. This file has ${body.length}.` };
  const seen = new Map();
  const out = body.map((cells, i) => {
    const r = Object.fromEntries(head.map((h, k) => [h, String(cells[k] ?? '').trim()]));
    const errors = [];
    const text = r.question_text;
    if (text.length < 5) errors.push('question is missing or too short');
    tooLong(errors, 'question', text, 1000);
    tooLong(errors, 'question_bn', r.question_bn || '', 1000);
    const key = text.toLowerCase().replace(/\s+/g, ' ');
    if (key && seen.has(key)) errors.push(`same question as row ${seen.get(key)}`); else if (key) seen.set(key, i + 2);
    const data = kind === 'mcq' ? mcqRow(r, errors) : interviewRow(r, errors);
    return { row: i + 2, errors, data: errors.length ? null : data };
  });
  const valid = out.filter((x) => !x.errors.length).length;
  return { kind, rows: out, valid, invalid: out.length - valid };
}

function interviewRow(r, errors) {
  if (!r.model_answer) errors.push('model_answer is missing');
  tooLong(errors, 'model_answer', r.model_answer, 3000);
  const groups = coreGroups(r.core_keywords);
  if (!groups.length) errors.push('core_keywords is missing (example: index~indexes | faster lookup)');
  ['core_keywords', 'support_keywords', 'negative_keywords'].forEach((c) => tooLong(errors, c, r[c] || '', 2000));
  const level = (r.level || 'junior').toLowerCase();
  if (!LEVELS.includes(level)) errors.push(`level must be one of ${LEVELS.join(', ')}`);
  const required = intIn(r.required_core, 1, 10, Math.min(2, groups.length || 1), errors, 'required_core');
  if (groups.length && required > groups.length) errors.push(`required_core is ${required} but there are only ${groups.length} core points`);
  const keywords = {
    core_keywords: r.core_keywords, support_keywords: r.support_keywords || '', negative_keywords: r.negative_keywords || '', required_core: required,
    support_cap: intIn(r.support_cap, 0, 10, 3, errors, 'support_cap'), neg_penalty_each: intIn(r.neg_penalty_each, 0, 100, 15, errors, 'neg_penalty_each'),
    neg_penalty_cap: intIn(r.neg_penalty_cap, 0, 100, 40, errors, 'neg_penalty_cap'),
  };
  return { en: r.question_text, bn: r.question_bn || '', model_answer: r.model_answer, level, category: r.category || 'General', skills: String(r.skills || '').split(/[|,]/).map((x) => x.trim()).filter(Boolean), keywords };
}

function mcqRow(r, errors) {
  const letters = ['a', 'b', 'c', 'd'];
  const options = letters.map((l) => r[`option_${l}`] || '');
  const used = options.filter(Boolean).length;
  const gap = options.findIndex((o, i) => !o && options.slice(i + 1).some(Boolean));
  if (!options[0] || !options[1]) errors.push('option_a and option_b are required');
  else if (gap >= 0) errors.push(`option_${letters[gap]} is empty but a later option is filled`);
  options.forEach((o, i) => tooLong(errors, `option_${letters[i]}`, o, 300));
  const ans = (r.answer || '').toUpperCase();
  const at = 'ABCD'.indexOf(ans);
  if (ans.length !== 1 || at < 0) errors.push('answer must be A, B, C or D');
  else if (!options[at]) errors.push(`answer is ${ans} but option_${ans.toLowerCase()} is empty`);
  const difficulty = (r.difficulty || 'medium').toLowerCase();
  if (!DIFFS.includes(difficulty)) errors.push(`difficulty must be one of ${DIFFS.join(', ')}`);
  tooLong(errors, 'explanation', r.explanation || '', 2000);
  return { text: r.question_text, options: options.slice(0, Math.max(used, 2)), answer: at, explanation: r.explanation || '', subject: r.subject || 'Organization', topic: r.topic || 'Custom', difficulty };
}

/** Rows for downloadCsv(): header + sample rows (and the sample file is the same thing with the examples filled in). */
export const templateRows = (kind, withSample = false) => (kind === 'mcq'
  ? [MCQ_COLUMNS, ...(withSample ? MCQ_SAMPLE : [])] : [INTERVIEW_COLUMNS, ...(withSample ? INTERVIEW_SAMPLE : [])]);
