// Talks to the FastAPI session endpoints (backend/app). Every function fails soft: null means "use the local flow".
// Every step logs to the browser console with the prefix [session]. Filter the Console tab by "session" to follow it.
import { backendRole, backendLevel } from './interviewQuestions';
import { supabase } from '../lib/supabase';
import { demoAnswer, demoReport, isDemoId } from './demoMode';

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

const SOURCE = (q) => (q.id.startsWith('bank_') ? 'bank' : q.kind === 'followup' ? 'ai' : q.kind === 'github' ? 'github' : q.kind === 'cv' ? 'cv' : 'local');
const TYPE = (q) => (q.kind === 'tech' || q.kind === 'cv' || q.kind === 'github' || q.kind === 'followup' ? 'technical' : q.kind === 'situational' ? 'situational' : 'HR');

/** App question -> the backend's Question shape (POST /session/start `questions`). The id is what ties the two lists together. */
export const toBackendQuestion = (q, lang) => ({
  id: q.id,
  text: (lang === 'bn' ? q.bn : q.en) || q.en || '',
  type: TYPE(q),
  skill: q.topic || null,
  difficulty: 2,
  source: SOURCE(q),
  reason: q.reason || '',
  // The model answer guides the server's LLM scoring (intro, CV, GitHub). An organization's question also brings keywords.
  model_answer: (lang === 'bn' ? q.model?.bn : q.model?.en) || q.model?.en || null,
  ...(q.keywords ? { keywords: q.keywords } : {}),
});

export async function startBackendSession(user, {
  lang,
  audioOnly,
  subtitles,
  minutes,
  questions = [],
  skills = '',
  course = null,
}) {
  const off = why();
  if (off) {
    log('start SKIPPED:', off);
    return null;
  }

  const role = backendRole(user.prep) || (course ? 'Developer' : null); // the role only labels a viva; the questions come from the course
  if (!role) {
    log('start SKIPPED: no backend role for designation', JSON.stringify(user.prep?.designation));
    return null;
  }

  // Convert the CV skills string into the list[str] expected by the backend.
  const cvSkills = Array.isArray(skills)
    ? skills
    : String(skills).split(',').map((s) => s.trim()).filter(Boolean);

  const payload = {
    user_id: String(user.id),
    role,
    level: backendLevel(user.prep?.level),
    language: lang === 'bn' ? 'bn' : 'en',
    mode: audioOnly ? 'audio' : 'video',
    subtitles: !!subtitles,
    use_github_questions: !!user.prep?.github,
    minutes,
    skills: cvSkills,
    questions: questions.map((q) => toBackendQuestion(q, lang)),
    ...(course ? { course } : {}),
  };

  log('start ->', url('/session/start'), `| minutes=${minutes} | skills=${payload.skills.length} | sending ${payload.questions.length} questions:`,
    payload.questions.map((q) => `${q.id} (${q.source})`));

  try {
    const res = await fetch(url('/session/start'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${(await supabase?.auth.getSession())?.data.session?.access_token || ''}` },
      signal: AbortSignal.timeout(15000),
      body: JSON.stringify(payload),
    });

    if (res.status === 429) {
      // Rate limit or daily quota (backend services/limits.py). Do not fall back to the local flow: that would dodge the limit.
      const body = await res.json().catch(() => ({}));
      log('start LIMITED', body.detail, '| retry after', res.headers.get('Retry-After'), 's');
      throw Object.assign(new Error(body.detail || 'Too many interviews started. Please try again later.'), { code: 'limit' });
    }

    if (!res.ok) {
      log('start FAILED', res.status, await res.text());
      return null;
    }

    const data = await res.json();
    log('start OK, session_id =', data.session_id, data);

    const sent = payload.questions;
    const okTotal = data.total_questions === sent.length;
    const okFirst = data.question?.id === sent[0]?.id;

    console.log(`[verify step 2] ${okTotal && okFirst ? 'PASS' : 'FAIL'} | /session/start answered 200 with session_id | backend stored ${data.total_questions}/${sent.length} questions | first question id from backend = ${data.question?.id} (expected ${sent[0]?.id})`);

    return data;
  } catch (e) {
    if (e?.code === 'limit') throw e;
    log('start ERROR (is the backend running on this URL? CORS?)', e);
    return null;
  }
}

/** Uploads one answer. blob = null (skipped, or nothing recorded) is sent as skipped=true so the server still moves to the next question. */
export async function sendBackendAnswer(sessionId, blob, { language, questionIndex, posture, skipped }) {
  if (isDemoId(sessionId)) return demoAnswer(sessionId, { skipped }); // offline demo mode: the recorded reply
  const off = why();
  if (off) {
    log('answer SKIPPED:', off);
    return null;
  }
  if (!sessionId) {
    log('answer SKIPPED: no session id');
    return null;
  }

  const noAudio = !!skipped || !blob;
  if (!skipped && !blob) {
    log('answer: no audio was recorded (microphone blocked or MediaRecorder unsupported) -> sending skipped=true so the server still advances');
  }

  log('answer ->', `/session/${sessionId}/answer`, {
    skipped: noAudio,
    bytes: blob?.size ?? 0,
    type: blob?.type,
    language,
    question_index: questionIndex,
    posture,
  });

  try {
    const fd = new FormData();
    if (!noAudio) {
      fd.append('audio', blob, `answer.${blob.type.includes('ogg') ? 'ogg' : blob.type.includes('mp4') ? 'm4a' : 'webm'}`);
    }
    fd.append('skipped', noAudio ? 'true' : 'false');
    fd.append('language', language === 'bn' ? 'bn' : 'en');
    fd.append('question_index', String(questionIndex));
    if (posture) fd.append('posture', JSON.stringify(posture));

    const res = await fetch(url(`/session/${encodeURIComponent(sessionId)}/answer`), {
      method: 'POST',
      body: fd,
      signal: AbortSignal.timeout(60000),
    });

    if (!res.ok) {
      log('answer FAILED', res.status, await res.text());
      return null;
    }

    const data = await res.json();
    log('answer OK, score =', data.score?.overall, '| done =', data.done, '| next_question =', data.next_question?.id ?? null, '| transcript =', data.transcript, data);
    return data;
  } catch (e) {
    log('answer ERROR', e);
    return null;
  }
}

export async function finishBackendSession(sessionId) {
  if (isDemoId(sessionId)) return demoReport(sessionId);
  const off = why();
  if (off) {
    log('finish SKIPPED:', off);
    return null;
  }
  if (!sessionId) {
    log('finish SKIPPED: no session id');
    return null;
  }

  log('finish ->', `/session/${sessionId}/finish`);

  try {
    const res = await fetch(url(`/session/${encodeURIComponent(sessionId)}/finish`), {
      method: 'POST',
      signal: AbortSignal.timeout(20000),
    });

    if (!res.ok) {
      log('finish FAILED', res.status, await res.text());
      return null;
    }

    const data = await res.json();
    log('finish OK, overall =', data.overall, data);
    return data;
  } catch (e) {
    log('finish ERROR', e);
    return null;
  }
}

/** GET /reports/{id}: the backend's report for a finished session (step 8). null = use the local report only. */
export async function getBackendReport(sessionId) {
  if (isDemoId(sessionId)) return demoReport(sessionId);
  const off = why();
  if (off) {
    log('report SKIPPED:', off);
    return null;
  }
  if (!sessionId) {
    log('report SKIPPED: no session id');
    return null;
  }

  log('report ->', `/reports/${sessionId}`);

  try {
    const res = await fetch(url(`/reports/${encodeURIComponent(sessionId)}`), {
      signal: AbortSignal.timeout(20000),
    });

    if (!res.ok) {
      log('report FAILED', res.status, await res.text());
      return null;
    }

    const data = await res.json();
    log('report OK, overall =', data.overall, '| answers =', data.answers?.length, data);
    return data;
  } catch (e) {
    log('report ERROR', e);
    return null;
  }
}