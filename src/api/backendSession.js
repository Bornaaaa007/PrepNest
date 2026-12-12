// Talks to the FastAPI session endpoints (backend/app). Every function fails soft: null means "use the local flow".
// Every step logs to the browser console with the prefix [session]. Filter the Console tab by "session" to follow it.
import { backendRole, backendLevel } from './interviewQuestions';

const API = import.meta.env.VITE_API_URL;
const FLAG = import.meta.env.VITE_USE_BACKEND_SESSION;
const ON = FLAG === 'true';
const url = (p) => `${API.replace(/\/$/, '')}${p}`;
const log = (...a) => console.log('[session]', ...a);

log('config ->', { VITE_API_URL: API, VITE_USE_BACKEND_SESSION: FLAG, enabled: ON && !!API });

function why() {
  if (!ON) return `flag off (VITE_USE_BACKEND_SESSION is ${JSON.stringify(FLAG)}, must be "true"; restart npm run dev after editing .env)`;
  if (!API) return 'VITE_API_URL is not set';
  return null;
}

export async function startBackendSession(user, { lang, audioOnly, subtitles }) {
  const off = why();
  if (off) { log('start SKIPPED:', off); return null; }
  const role = backendRole(user.prep);
  if (!role) { log('start SKIPPED: no backend role for designation', JSON.stringify(user.prep?.designation)); return null; }
  const payload = {
    user_id: String(user.id), role, level: backendLevel(user.prep?.level),
    language: lang === 'bn' ? 'bn' : 'en', mode: audioOnly ? 'audio' : 'video',
    subtitles: !!subtitles, use_github_questions: !!user.prep?.github,
  };
  log('start ->', url('/session/start'), payload);
  try {
    const res = await fetch(url('/session/start'), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(15000),
      body: JSON.stringify(payload),
    });
    if (!res.ok) { log('start FAILED', res.status, await res.text()); return null; }
    const data = await res.json();
    log('start OK, session_id =', data.session_id, data);
    return data;
  } catch (e) { log('start ERROR (is the backend running on this URL? CORS?)', e); return null; }
}

export async function sendBackendAnswer(sessionId, blob, { language, questionIndex, posture }) {
  const off = why();
  if (off) { log('answer SKIPPED:', off); return null; }
  if (!sessionId) { log('answer SKIPPED: no session id'); return null; }
  if (!blob) { log('answer SKIPPED: no audio recorded (microphone blocked or MediaRecorder unsupported)'); return null; }
  const ext = blob.type.includes('ogg') ? 'ogg' : blob.type.includes('mp4') ? 'm4a' : 'webm';
  const idx = Math.min(questionIndex, 4); // the stub backend has 5 fixed questions
  log('answer ->', `/session/${sessionId}/answer`, { bytes: blob.size, type: blob.type, language, question_index: idx, posture });
  try {
    const fd = new FormData(); // no Content-Type header: the browser adds the multipart boundary
    fd.append('audio', blob, `answer.${ext}`);
    fd.append('language', language === 'bn' ? 'bn' : 'en');
    fd.append('question_index', String(idx));
    if (posture) fd.append('posture', JSON.stringify(posture));
    const res = await fetch(url(`/session/${encodeURIComponent(sessionId)}/answer`), { method: 'POST', body: fd, signal: AbortSignal.timeout(60000) });
    if (!res.ok) { log('answer FAILED', res.status, await res.text()); return null; }
    const data = await res.json();
    log('answer OK, score =', data.score?.overall, '| transcript =', data.transcript, data);
    return data;
  } catch (e) { log('answer ERROR', e); return null; }
}

export async function finishBackendSession(sessionId) {
  const off = why();
  if (off) { log('finish SKIPPED:', off); return null; }
  if (!sessionId) { log('finish SKIPPED: no session id'); return null; }
  log('finish ->', `/session/${sessionId}/finish`);
  try {
    const res = await fetch(url(`/session/${encodeURIComponent(sessionId)}/finish`), { method: 'POST', signal: AbortSignal.timeout(20000) });
    if (!res.ok) { log('finish FAILED', res.status, await res.text()); return null; }
    const data = await res.json();
    log('finish OK, overall =', data.overall, data);
    return data;
  } catch (e) { log('finish ERROR', e); return null; }
}