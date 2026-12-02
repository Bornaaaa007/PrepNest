// Grades short / open answers in practice sessions (FR-5.5). Reuses the interview scoring engine (scoreAnswer in part3.js)
// and adds a check of every rubric criterion. DEMO heuristic: the real build sends the answer and rubric to an LLM.
import { scoreAnswer } from './part3';
import { rubricLines } from '../data/questionTypes';

const words = (s) => String(s).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 4);
const stem = (w) => w.slice(0, 5); // "indexes" and "indexing" both start with "index"
const PASS = 60; // overall score (0-100) that counts as correct

/** A criterion is met when about a third of its meaningful words appear in the answer (prefix match). */
function criterionMet(criterion, answerStems) {
  const ws = words(criterion);
  if (!ws.length) return false;
  return ws.filter((w) => answerStems.has(stem(w))).length / ws.length >= 0.3;
}

export function gradeWritten(q, text) {
  const answer = String(text ?? '').trim();
  const rubric = rubricLines(q.rubric);
  if (!answer) return { score: 0, verdict: 'skipped', criteria: rubric.map((c) => ({ text: c, met: false })), correct: false };
  const stems = new Set(words(answer).map(stem));
  const criteria = rubric.map((c) => ({ text: c, met: criterionMet(c, stems) }));
  const coverage = criteria.length ? criteria.filter((c) => c.met).length / criteria.length : 0;
  // the engine looks at keywords from the reference + rubric, answer length and structure
  const keys = [...new Set([...words(q.reference || ''), ...rubric.flatMap(words)])].slice(0, 14);
  const engine = scoreAnswer({ kind: q.type === 'open' ? 'situational' : 'tech', keys: { en: keys, bn: [] } }, answer, q.lang);
  const score = Math.round(coverage * 100 * 0.65 + engine.overall * 0.35);
  return { score, verdict: score >= 65 ? 'correct' : score >= 40 ? 'acceptable' : 'weak', criteria, correct: score >= PASS, engine: { content: engine.content, completeness: engine.completeness, structure: engine.structure } };
}
