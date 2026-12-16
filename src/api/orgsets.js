// Organization question sets (localStorage, like the rest of the mock API). One key per organization: vm_orgsets_{orgId}
//   { n: last question number used, sets: [{ id, name, kind: 'interview' | 'mcq', fileName, createdAt, questions: [...] }] }
// Question ids are org_<orgId>_<n>. n only grows, so a deleted question's id is never given to a new one.
// Interview questions keep the keyword row (same columns as interview_answer_keywords.csv); MCQs are stored in the question-bank shape.
// This file must not import ./index (index imports it, for getQuestion).
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const key = (orgId) => `vm_orgsets_${orgId}`;
const load = (orgId) => { const v = read(key(orgId), null); return v && Array.isArray(v.sets) ? v : { n: 0, sets: [] }; };
const bangla = /[ঀ-৿]/;

/** The organization a user belongs to: an org account is its own id, a student is found through the referral code they joined with. */
export function orgIdOf(user) {
  if (!user) return null;
  if (user.role === 'org') return user.id;
  if (!user.org?.code) return null;
  return read('vm_codes', []).find((c) => c.code === user.org.code)?.orgId || null;
}

export const listOrgSets = (orgId) => (orgId ? load(orgId).sets : []);

/** `valid` = the rows from validateSheet() that passed. Returns the saved set. */
export function saveOrgSet(orgId, { name, kind, fileName, rows }) {
  const store = load(orgId);
  let n = store.n;
  const questions = rows.map((r) => {
    n += 1;
    const id = `org_${orgId}_${n}`;
    if (kind === 'mcq') {
      const d = r.data;
      return { id, kind: 'mcq', tracks: ['tech'], subject: d.subject, topic: d.topic, difficulty: d.difficulty, lang: bangla.test(d.text) ? 'bn' : 'en', text: d.text, options: d.options, answer: d.answer, explanation: d.explanation, source: 'org', orgId, row: r.row };
    }
    const d = r.data;
    return { id, kind: 'interview', en: d.en, bn: d.bn, model_answer: d.model_answer, level: d.level, category: d.category, skills: d.skills, keywords: d.keywords, orgId, row: r.row };
  });
  const set = { id: `set_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, name: name || fileName || 'Question set', kind, fileName: fileName || '', createdAt: Date.now(), questions };
  localStorage.setItem(key(orgId), JSON.stringify({ n, sets: [set, ...store.sets] }));
  return set;
}

export function deleteOrgSet(orgId, setId) {
  const store = load(orgId);
  localStorage.setItem(key(orgId), JSON.stringify({ ...store, sets: store.sets.filter((s) => s.id !== setId) }));
}

export function orgQuestions(orgId, kind) {
  return listOrgSets(orgId).filter((s) => !kind || s.kind === kind).flatMap((s) => s.questions);
}

/** Resolves an org_<orgId>_<n> id to its question (MCQ in bank shape, or an interview question), or undefined. Used by getQuestion(). */
export function getOrgQuestion(id) {
  const m = typeof id === 'string' && /^org_(.+)_(\d+)$/.exec(id);
  if (!m) return undefined;
  for (const s of load(m[1]).sets) { const q = s.questions.find((x) => x.id === id); if (q) return q; }
  return undefined;
}

/** An interview question in the shape the interview room and the report use (same as toAppQuestion in interviewQuestions.js). */
export const toAppInterviewQuestion = (q, orgName = '') => ({
  id: q.id, kind: 'tech', en: q.en, bn: q.bn || q.en,
  model: { en: q.model_answer, bn: q.model_answer },
  keys: { en: q.keywords.core_keywords.split('|').map((g) => g.split('~')[0].trim()).filter(Boolean), bn: [] },
  reason: orgName ? `From ${orgName}` : '', difficulty: 2, keywords: q.keywords, org: true,
});

/** Head view: per question, how it went. MCQ: % correct from the students' practice results. Interview: average score from their reports. */
export function questionStats(orgId, { results = [], interviews = [] } = {}) {
  const mcq = {}; const iv = {};
  results.forEach((r) => (r.items || []).forEach((i) => {
    if (!String(i.id).startsWith(`org_${orgId}_`) || i.skipped) return;
    const m = (mcq[i.id] ||= { asked: 0, correct: 0 }); m.asked += 1; if (i.correct) m.correct += 1;
  }));
  interviews.forEach((r) => (r.answers || []).forEach((a) => {
    const s = a.scores?.overall;
    if (!String(a.qid).startsWith(`org_${orgId}_`) || typeof s !== 'number' || a.scores.verdict === 'skipped') return;
    const m = (iv[a.qid] ||= { asked: 0, total: 0 }); m.asked += 1; m.total += s;
  }));
  return orgQuestions(orgId).map((q) => {
    if (q.kind === 'mcq') { const m = mcq[q.id]; return { q, kind: 'mcq', asked: m?.asked || 0, pct: m ? Math.round((100 * m.correct) / m.asked) : null }; }
    const m = iv[q.id]; return { q, kind: 'interview', asked: m?.asked || 0, avg: m ? Math.round(m.total / m.asked) : null };
  });
}
