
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
  'tech-pm': 'Product Manager',
};

const LEVELS = {
  fresher: 'junior',
  junior: 'junior',
  mid: 'mid',
  senior: 'senior',
};

const KINDS = {
  technical: 'tech',
  situational: 'situational',
  HR: 'hr',
};

const EMPTY_SKILL = /^(no|none|nil|n\/?a|not applicable|-+)$/i;

function normalizeSkills(value) {
  const values = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? value.split(/[,;\n]/)
      : [];

  return values
    .map((item) => {
      if (item && typeof item === 'object') {
        return item.name || item.skill || item.en || '';
      }
      return item;
    })
    .map((item) => String(item || '').trim())
    .filter((item) => item && !EMPTY_SKILL.test(item));
}

export function candidateSkills(prep, cv) {
  const fromProfile = [
    ...(prep?.skills || []).map((id) => findSkill(id)?.en || id),
    ...(prep?.extraSkills || []),
  ];

  const fromCv = normalizeSkills(cv?.skills);

  const seen = new Set();
  return [...fromProfile, ...fromCv].reduce((result, skill) => {
    const value = String(skill || '').trim();
    const key = value.toLowerCase();

    if (value && !EMPTY_SKILL.test(value) && !seen.has(key)) {
      seen.add(key);
      result.push(value);
    }

    return result;
  }, []);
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
  difficulty: q.difficulty,
});

// Bank question ids this browser has been asked, oldest first, so new interviews get different ones.
const ASKED = 'vm_asked_bank_questions';

const askedIds = () => {
  try {
    return JSON.parse(localStorage.getItem(ASKED)) || [];
  } catch {
    return [];
  }
};

export function rememberAsked(questions) {
  const ids = questions
    .filter((q) => q.id.startsWith('bank_'))
    .map((q) => q.id.slice(5));

  const all = [...askedIds().filter((id) => !ids.includes(id)), ...ids].slice(-200);

  try {
    localStorage.setItem(ASKED, JSON.stringify(all));
  } catch {
    // Storage unavailable.
  }
}

export async function fetchBankQuestions(prep, cv, count) {
  const role = ROLES[prep?.designation];

  if (!API || !role || count <= 0) {
    console.log(
      '[bank] SKIPPED:',
      !API ? 'VITE_API_URL is not set' : !role ? `no backend role for ${prep?.designation}` : 'count is 0'
    );
    return [];
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10000);

  console.log('[bank] POST /questions/plan ->', { role, count });

  try {
    const res = await fetch(`${API.replace(/\/$/, '')}/questions/plan`, {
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
    });

    console.log('[bank] status', res.status);

    if (!res.ok) {
      console.log('[bank] FAILED', await res.text());
      return [];
    }

    const data = await res.json();
    const questions = data.questions || [];

    console.log(`[bank] OK, got ${questions.length} questions`, questions);

    // Preserve backend ordering: skill relevance first, then difficulty progression.
    return questions.map(toAppQuestion);
  } catch (error) {
    console.error('[question bank] Failed:', error);
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export const backendRole = (prep) => ROLES[prep?.designation];
export const backendLevel = (level) => LEVELS[level] || 'junior';
