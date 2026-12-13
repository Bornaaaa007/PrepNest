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

export function candidateSkills(prep, cv) {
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

export const toAppQuestion = (q) => ({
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

// Bank question ids this browser has been asked, oldest first, so new interviews get different ones.
const ASKED = 'vm_asked_bank_questions';
const askedIds = () => { try { return JSON.parse(localStorage.getItem(ASKED)) || []; } catch { return []; } };
export function rememberAsked(questions) {
  const ids = questions.filter((q) => q.id.startsWith('bank_')).map((q) => q.id.slice(5));
  const all = [...askedIds().filter((id) => !ids.includes(id)), ...ids].slice(-200);
  try { localStorage.setItem(ASKED, JSON.stringify(all)); } catch { /* storage unavailable */ }
}

export async function fetchBankQuestions(prep, cv, count) {
  const role = ROLES[prep?.designation];

  if (!API || !role || count <= 0) {
    console.log('[bank] SKIPPED:', !API ? 'VITE_API_URL is not set' : !role ? `no backend role for ${prep?.designation}` : 'count is 0');
    return [];
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10000);

  console.log('[bank] POST /questions/plan ->', { role, count });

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
          exclude_ids: askedIds(),
        }),
      }
    );

    console.log('[bank] status', res.status);
    if (!res.ok) { console.log('[bank] FAILED', await res.text()); return []; }

    const data = await res.json();

    const questions = data.questions || [];
    console.log(`[bank] OK, got ${questions.length} questions`, questions);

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

export const backendRole = (prep) => ROLES[prep?.designation];
export const backendLevel = (level) => LEVELS[level] || 'junior';