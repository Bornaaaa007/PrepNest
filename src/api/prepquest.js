// PrepQuest data layer. The page only calls getProblems, getSolved, setSolved and accountAvailable,
// so switching from sample data and device ticks to the real API touches this file only.
import { supabase, isCloudId } from '../lib/supabase';
import { SAMPLE_PROBLEMS } from '../data/prepquestSample';

const API = import.meta.env.VITE_API_URL;
const LIVE_LIST = false;      // step 7: set to true once GET /prepquest/problems is live on Render
const LIVE_TICKS = false;     // step 8: set to true once GET and POST /prepquest/progress are live
const log = (...a) => console.log('[prepquest]', ...a);
const localKey = (userId) => `prepnest.prepquest.${userId}`;
const CACHE_KEY = 'prepnest.prepquest.problems';

// ---------- device storage (ticks and the problem list cache) ----------
function readLocal(user) {
  try { return new Set(JSON.parse(localStorage.getItem(localKey(user.id)) || '[]')); } catch { return new Set(); }
}
function writeLocal(user, set) {
  localStorage.setItem(localKey(user.id), JSON.stringify([...set]));
}

// ---------- account (only when the flag is on, the user is a real Supabase user, and there is a token) ----------
async function authHeaders() {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : null;
}

/** True when ticks are saved to the account for this user (false means: saved on this device). */
export async function accountAvailable(user) {
  if (!LIVE_TICKS || !API || !isCloudId(user?.id)) return false;
  return !!(await authHeaders());
}

async function accountGet() {
  const headers = await authHeaders();
  const res = await fetch(`${API}/prepquest/progress`, { headers });
  if (!res.ok) throw new Error(`progress ${res.status}`);
  const body = await res.json();
  return new Set(body.solved.map((s) => s.problem_id));
}

async function accountPost(problemId, solved) {
  const headers = await authHeaders();
  const res = await fetch(`${API}/prepquest/progress`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ problem_id: problemId, solved }),
  });
  if (!res.ok) throw new Error(`progress ${res.status}`);
}

// ---------- public functions ----------

/** All problems (about 90). The page filters in the browser. */
export async function getProblems() {
  if (!LIVE_LIST || !API) {
    log('problems: sample data', SAMPLE_PROBLEMS.length);
    return SAMPLE_PROBLEMS;
  }
  try {
    const res = await fetch(`${API}/prepquest/problems`);
    if (!res.ok) throw new Error(`problems ${res.status}`);
    const body = await res.json();
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(body.problems)); } catch { /* cache is best effort */ }
    log('problems: from the API', body.problems.length);
    return body.problems;
  } catch (e) {
    log('problems: request failed, using the cached list', e.message);
    try {
      const cached = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
      if (Array.isArray(cached) && cached.length) return cached;
    } catch { /* fall through to the sample */ }
    return SAMPLE_PROBLEMS;
  }
}

/** Set of solved problem ids for this user. */
export async function getSolved(user) {
  const local = readLocal(user);
  if (!(await accountAvailable(user))) {
    log('ticks: device', local.size);
    return local;
  }
  try {
    const remote = await accountGet();
    // First time the account works: send ticks that only exist on this device once, then clear the device copy.
    const onlyLocal = [...local].filter((id) => !remote.has(id));
    if (local.size) {
      for (const id of onlyLocal) {
        try { await accountPost(id, true); remote.add(id); } catch (e) { log('tick upload failed, keeping it on the device', id, e.message); return new Set([...remote, ...local]); }
      }
      writeLocal(user, new Set());
      log('ticks: moved device ticks to the account', onlyLocal.length);
    }
    log('ticks: account', remote.size);
    return remote;
  } catch (e) {
    log('ticks: account request failed, using the device', e.message);
    return local;
  }
}

/** Save one tick. Returns true if it went to the account, false if it was saved on this device. Throws only if nothing could save it. */
export async function setSolved(user, problemId, solved) {
  if (await accountAvailable(user)) {
    try {
      await accountPost(problemId, solved);
      log('tick saved to the account', problemId, solved);
      return true;
    } catch (e) {
      log('account save failed (401, 503 or network), saving on the device', problemId, e.message);
    }
  }
  const set = readLocal(user);
  if (solved) set.add(problemId); else set.delete(problemId);
  writeLocal(user, set);
  log('tick saved on the device', problemId, solved);
  return false;
}