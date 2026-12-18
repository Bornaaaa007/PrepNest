// Course viva (student): a whole-course oral exam from the backend's university question bank.
// GET /viva/courses and POST /viva/plan. The viva itself runs through the normal /session/* endpoints (see backendSession.js).
import { listInterviews } from './part3';

const API = import.meta.env.VITE_API_URL;
const url = (p) => `${String(API).replace(/\/$/, '')}${p}`;

/** A student (chosen at sign-up) takes course vivas; every other personal account, including older ones with no choice saved, is a job candidate. */
export const isStudent = (user) => user?.role === 'personal' && user?.kind === 'student';

/** A viva needs the backend session (scoring and the weak-topic report happen there). */
export const vivaAvailable = () => import.meta.env.VITE_USE_BACKEND_SESSION === 'true' && !!API;

// The free Render server sleeps when idle and takes 30 to 60 seconds to wake up, so wait longer than 10 seconds and try twice
// before telling the student the courses could not be loaded.
export async function listCourses() {
  let lastErr;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url('/viva/courses'), { signal: AbortSignal.timeout(45000) });
      if (!res.ok) throw new Error(`courses ${res.status}`);
      return await res.json();
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr;
}

export async function planViva(course, minutes, excludeIds = []) {
  const res = await fetch(url('/viva/plan'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(15000),
    body: JSON.stringify({ course, minutes, exclude_ids: excludeIds }),
  });
  if (!res.ok) throw new Error(`plan ${res.status}`);
  return res.json();
}

/** The backend's Question -> the app's question shape. Viva questions are English only (the bank has no Bangla text). */
export const toAppQuestion = (q) => ({
  id: q.id,
  kind: 'tech',
  en: q.text,
  bn: q.text,
  reason: q.reason,
  topic: q.skill || null,
  model: { en: q.model_answer || '', bn: q.model_answer || '' },
  keys: { en: [], bn: [] },
});

/** Question ids from the user's last `n` vivas of this course, so the next viva prefers new questions. */
export async function recentVivaIds(userId, course, n = 2) {
  try {
    const list = await listInterviews(userId);
    return list
      .filter((r) => r.course === course)
      .sort((a, b) => (b.finishedAt || 0) - (a.finishedAt || 0))
      .slice(0, n)
      .flatMap((r) => (r.answers || []).map((a) => a.qid));
  } catch {
    return [];
  }
}