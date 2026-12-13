// Grades short / open answers in practice sessions.
// Round 1 prototype: returns a fixed demo grade. No real answer analysis happens in this build.
import { rubricLines } from '../data/questionTypes';

export function gradeWritten(q, text) {
  const answer = String(text ?? '').trim();
  const rubric = rubricLines(q.rubric);
  if (!answer) return { score: 0, verdict: 'skipped', criteria: rubric.map((c) => ({ text: c, met: false })), correct: false };
  return { score: 72, verdict: 'correct', criteria: rubric.map((c) => ({ text: c, met: true })), correct: true, engine: { content: 72, completeness: 68, structure: 70 } };
}
