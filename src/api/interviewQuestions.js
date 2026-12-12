// Swaps the built-in technical, situational and HR questions for ones from the FastAPI question bank.
// Any failure keeps the built-in questions, so an interview always starts.
import { findSkill } from '../data/profile';

import { startBackendSession } from './backendSession';

const API = import.meta.env.VITE_API_URL;

// App designation -> role name used in the question bank.
const ROLES = {
  'tech-swe': 'Developer', 'tech-qa': 'Developer', 'bb-ap': 'Developer', 'sob-ap': 'Developer',
  'tech-ml': 'AI/ML', 'tech-net': 'IT', 'bcs-tech': 'IT', 'tech-ba': 'Data Analyst',
};
const LEVELS = { fresher: 'junior', junior: 'junior', mid: 'mid' };
const KINDS = { technical: 'tech', situational: 'situational', HR: 'hr' };

function candidateSkills(prep, cv) {
  const fromProfile = [...(prep?.skills || []).map((id) => findSkill(id)?.en || id), ...(prep?.extraSkills || [])];
  const fromCv = (cv?.skills || '').split(/[,;\n]/);
  return [...new Set([...fromProfile, ...fromCv].map((s) => String(s).trim()).filter(Boolean))];
}

async function fetchPlan(prep, cv) {
  const role = ROLES[prep?.designation];
  if (!API || !role) return [];
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10000);
  try {
    const res = await fetch(`${API.replace(/\/$/, '')}/questions/plan`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctrl.signal,
      body: JSON.stringify({ role, level: LEVELS[prep.level] || 'junior', skills: candidateSkills(prep, cv), num_questions: 10 }),
    });
    if (!res.ok) return [];
    return (await res.json()).questions || [];
  } catch { return []; } finally { clearTimeout(timer); }
}

// Skill matches first, the rest shuffled so two interviews are not identical.
function order(list) {
  const matched = (q) => q.reason.startsWith('Chosen because');
  const shuffled = [...list].sort(() => Math.random() - 0.5);
  return [...shuffled.filter(matched), ...shuffled.filter((q) => !matched(q))];
}

// Same shape as the questions in data/interviewBank.js.
const toAppQuestion = (q) => ({
  id: `bank_${q.id}`,
  kind: KINDS[q.type],
  en: q.text,
  bn: q.text,
  model: { en: q.model_answer || '', bn: q.model_answer || '' },
  keys: { en: [], bn: [] },
  reason: q.reason,
});

export async function withBankQuestions(builtIn, { prep, cv, lang }) {
  if (lang !== 'en') return builtIn; // the bank is English only
  const plan = await fetchPlan(prep, cv);
  const pools = {};
  for (const kind of Object.values(KINDS)) pools[kind] = order(plan.filter((q) => KINDS[q.type] === kind));
  return builtIn.map((q) => (pools[q.kind]?.length ? toAppQuestion(pools[q.kind].shift()) : q));
}

export const backendRole = (prep) => ROLES[prep?.designation];
export const backendLevel = (level) => LEVELS[level] || 'junior';