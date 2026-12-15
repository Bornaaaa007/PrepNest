// Offline demo mode (build plan Day 4, Member 1): one pre-recorded interview and its cached audio, served from
// the browser when the network fails, so the Demo Day demo still runs with the venue Wi-Fi down.
//
// What it replaces: only the BACKEND calls of an interview (start, answer, finish, report). The room, the report
// page and the local report are the normal ones. The recording is public/demo/session.json, built by
// backend/build_demo_session.py from the real scoring code; the report keeps stub=true so the page labels it demo data.
//
// When it is used (decided once per interview, in createInterview):
//   1. the user ticked "Use the demo interview" on the setup page (or opened any page with ?demo=1; ?demo=0 clears it)
//   2. the browser says it is offline
//   3. the backend /health fails FAST with a network error (a Wi-Fi that is up but a server that is asleep is NOT demo:
//      Render's free plan takes up to a minute to wake, which looks like a timeout, not a network error)
//
// The demo interview is English only, and the answers are not analysed: each question returns its recorded reply.
const API = import.meta.env.VITE_API_URL;
const FLAG = 'vm_demo';
const log = (...a) => console.log('[demo]', ...a);

export const DEMO_PREFIX = 'demo-';
export const isDemoId = (id) => typeof id === 'string' && id.startsWith(DEMO_PREFIX);

const ls = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* storage unavailable */ } },
  del: (k) => { try { localStorage.removeItem(k); } catch { /* storage unavailable */ } },
};

/** True when the demo is switched on by hand. */
export const demoSwitchedOn = () => ls.get(FLAG) === '1';
export const setDemoSwitch = (on) => (on ? ls.set(FLAG, '1') : ls.del(FLAG));

// ?demo=1 / ?demo=0 on any page load
try {
  const q = new URLSearchParams(window.location.search).get('demo');
  if (q === '1') setDemoSwitch(true);
  if (q === '0') setDemoSwitch(false);
} catch { /* not in a browser */ }

let bundle = null;
let audio = null;

/** The recorded interview (cached by the service worker after the first online visit). Throws when it cannot be loaded. */
export async function loadDemo() {
  if (bundle) return bundle;
  const res = await fetch('/demo/session.json', { cache: 'force-cache' });
  if (!res.ok) throw new Error(`demo recording not found (${res.status})`);
  const data = await res.json();
  if (!Array.isArray(data.questions) || data.questions.length === 0 || data.answers?.length !== data.questions.length) throw new Error('demo recording is not valid');
  bundle = data;
  return bundle;
}

/** { question id: url of its cached MP3 }. Empty when public/demo/audio/manifest.json is missing: the browser voice speaks instead. */
async function loadAudio(questions) {
  if (audio) return audio;
  audio = {};
  try {
    const res = await fetch('/demo/audio/manifest.json', { cache: 'force-cache' });
    const manifest = res.ok ? (await res.json()).en || {} : {};
    for (const q of questions) if (manifest[q.en]) audio[q.id] = `/demo/audio/${manifest[q.en]}`;
  } catch { /* no cached audio: browser voice */ }
  return audio;
}

/** Decides whether this interview runs on the recording. Returns null (use the backend) or { reason }. */
export async function demoDecision() {
  if (demoSwitchedOn()) return { reason: 'switched on' };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { reason: 'browser is offline' };
  if (!API) return null;
  try {
    await fetch(`${API.replace(/\/$/, '')}/health`, { signal: AbortSignal.timeout(6000), cache: 'no-store' });
    return null; // any HTTP answer, even an error page, means the server is reachable
  } catch (e) {
    const timedOut = e?.name === 'TimeoutError' || e?.name === 'AbortError';
    if (timedOut) { log('backend did not answer within 6 s: treating it as waking up, not as offline'); return null; }
    return { reason: 'backend unreachable (network error)' };
  }
}

/** What createInterview needs to build a demo session: the questions, a backend id and the cached audio. */
export async function demoSessionParts(reason) {
  const d = await loadDemo();
  const voice = await loadAudio(d.questions);
  const sessionId = `${DEMO_PREFIX}${Math.random().toString(36).slice(2, 10)}`;
  log(`DEMO MODE (${reason}): ${d.questions.length} recorded questions, ${Object.keys(voice).length} cached audio clips, session ${sessionId}`);
  return { questions: d.questions, voice, sessionId, lang: d.language || 'en' };
}

// ---- the four backend calls, answered from the recording (called from backendSession.js)

const answeredKey = (id) => `vm_demo_answered_${id}`;
const answeredCount = (id) => Number(ls.get(answeredKey(id)) || 0);

/** Reply for the next question of this demo session (same shape as POST /session/{id}/answer). */
export async function demoAnswer(sessionId, { skipped } = {}) {
  const d = await loadDemo();
  const index = Math.min(answeredCount(sessionId), d.answers.length - 1);
  ls.set(answeredKey(sessionId), String(index + 1));
  const rec = d.answers[index];
  log(`answer ${index + 1}/${d.answers.length} -> recorded reply${skipped ? ' (skipped: the recording still plays)' : ''}`);
  return { ...rec, session_id: sessionId };
}

/** The recorded report, cut to the answers given so far (an early End gives a shorter report). */
export async function demoReport(sessionId) {
  const d = await loadDemo();
  const n = Math.max(1, Math.min(answeredCount(sessionId) || d.answers.length, d.report.answers.length));
  return { ...d.report, report_id: sessionId, session_id: sessionId, answers: d.report.answers.slice(0, n), stub: true };
}
