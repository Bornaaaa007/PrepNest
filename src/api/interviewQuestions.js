
import { findSkill } from '../data/profile';

const API = import.meta.env.VITE_API_URL;

const ROLES = {
  'tech-swe': 'Developer',
  'tech-qa': 'Developer',
  'bb-ap': 'Developer',
  'sob-ap': 'Developer',
  'tech-ml': 'AI/ML',
  'tech-net': 'IT',
  'bcs-tech': 'IT',
  'tech-ba': 'Data Analyst',
};

const LEVELS = {
  fresher: 'junior',
  junior: 'junior',
  mid: 'mid',
};

const KINDS = {
  technical: 'tech',
  situational: 'situational',
  HR: 'hr',
};

function candidateSkills(prep, cv) {
  const fromProfile = [
    ...(prep?.skills || []).map((id) => findSkill(id)?.en || id),
    ...(prep?.extraSkills || []),
  ];

  const fromCv = (cv?.skills || '').split(/[,;\n]/);

  return [
    ...new Set(
      [...fromProfile, ...fromCv]
        .map((s) => String(s).trim())
        .filter(Boolean)
    ),
  ];
}

const toAppQuestion = (q) => ({
  id: `bank_${q.id}`,
  kind: KINDS[q.type] || 'tech',
  en: q.text,
  bn: q.text,
  model: {
    en: q.model_answer || '',
    bn: q.model_answer || '',
  },
  keys: {
    en: [],
    bn: [],
  },
  reason: q.reason || '',
});

export async function fetchBankQuestions(prep, cv, count) {
  const role = ROLES[prep?.designation];

  if (!API || !role || count <= 0) return [];

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10000);

  try {
    const res = await fetch(
      `${API.replace(/\/$/, '')}/questions/plan`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: ctrl.signal,
        body: JSON.stringify({
          role,
          level: LEVELS[prep?.level] || 'junior',
          skills: candidateSkills(prep, cv),
          num_questions: count,
        }),
      }
    );

    if (!res.ok) return [];

    const data = await res.json();

    const questions = data.questions || [];

    const matched = questions.filter((q) =>
      (q.reason || '').startsWith('Chosen because')
    );

    const unmatched = questions.filter(
      (q) => !(q.reason || '').startsWith('Chosen because')
    );

    const shuffled = (list) =>
      [...list].sort(() => Math.random() - 0.5);

    return [...shuffled(matched), ...shuffled(unmatched)]
      .map(toAppQuestion);
  } catch (error) {
    console.error('[question bank] Failed:', error);
    return [];
  } finally {
    clearTimeout(timer);
  }
}
