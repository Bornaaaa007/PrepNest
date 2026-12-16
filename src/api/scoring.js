// Keyword scores for question-bank answers, from the FastAPI backend (POST /score).
import { getOrgQuestion } from './orgsets';

const API = import.meta.env.VITE_API_URL;

const bankId = (id) => (/^bank_\d+$/.test(id) ? Number(id.slice(5)) : null);
const verdictFor = (score) => (score >= 70 ? 'correct' : score >= 40 ? 'acceptable' : 'weak');

/** Returns { [question id in the app]: scores }, or null if nothing could be scored. */
export async function fetchKeywordScores(answers) {
  const items = answers
    .filter((a) => (a.text || '').trim())
    .map((a) => {
      if (bankId(a.qid) !== null) return { question_id: bankId(a.qid), transcript: a.text };
      const own = getOrgQuestion(a.qid); // organization question: its keywords go with the answer
      return own?.keywords ? { question_id: a.qid, transcript: a.text, keywords: own.keywords } : null;
    })
    .filter(Boolean);
  if (!API || !items.length) return null;
  try {
    const res = await fetch(`${API.replace(/\/$/, '')}/score`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(20000),
      body: JSON.stringify({ answers: items }),
    });
    if (!res.ok) { console.log('[score] FAILED', res.status, await res.text()); return null; }
    const { results } = await res.json();
    console.log('[score] OK', results);
    if (!results.length) return null;
    return Object.fromEntries(results.map((r) => [typeof r.question_id === 'number' ? `bank_${r.question_id}` : r.question_id, {
      overall: r.score, verdict: verdictFor(r.score), hints: [],
      keywords: { covered: r.covered, missed: r.missed, wrong: r.wrong },
    }]));
  } catch (e) { console.log('[score] ERROR', e); return null; }
}