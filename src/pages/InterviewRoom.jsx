import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Mascot from '../components/Mascot';
import useNetwork from '../components/useNetwork';
import useCameraMonitor from '../components/useCameraMonitor';
import { Badge, Button, Loading, Modal } from '../components/ui';
import { useToast } from '../components/Toast';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';
import { COIN_RULES, FILLERS_BN, FILLERS_EN, earnCoins, finishInterview, getInterview, recordings, saveInterview, syncBackendScore } from '../api/part3';
import { finishBackendSession, sendBackendAnswer } from '../api/backendSession';
import { plannedTotal } from '../data/interviewBank';
import QuestionText, { CodeBlock, spokenText } from '../components/QuestionText';

const SR = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
const ALERT_GAP_MS = 20000; // FR-6.14: alerts are rate-limited
const POSTURE_EVENTS = ['slouch', 'lean', 'away', 'frame'];
const fmt = (sec) => `${String(Math.floor(Math.max(sec, 0) / 60)).padStart(2, '0')}:${String(Math.max(sec, 0) % 60).padStart(2, '0')}`;
const words = (s) => (s.trim() ? s.trim().split(/\s+/).length : 0);

/**
 * AI video-call style interview room (requirements 4.6.2 and 4.6.3).
 * Speech: browser SpeechSynthesis (questions) and SpeechRecognition (answers, Chrome/Edge/Android). If either is missing the
 * room falls back to subtitles and typed answers. Posture detection runs MediaPipe in the browser (see usePostureDetector);
 * the demo buttons raise the same events and remain useful when there is no camera or the model cannot load.
 *
 * Backend (optional, see api/backendSession.js): when the session has a backendId, the server owns the question order.
 * Each answer's audio clip is uploaded to POST /session/{id}/answer and the room waits for the reply: reply.next_question is the
 * question asked next (step 6) and reply.done = true ends the interview (step 7). If the backend fails, the room carries on with
 * the local list. Every step prints a [verify step N] PASS/FAIL line in the browser console.
 */
export default function InterviewRoom() {
  const { id } = useParams();
  const { t } = useI18n();
  const { user, setUser } = useAuth();
  const toast = useToast();
  const nav = useNavigate();

  const [s, setS] = useState(null);
  const [phase, setPhase] = useState('loading'); // loading | ready | asking | answering | paused | finishing
  const [text, setText] = useState('');
  const [interim, setInterim] = useState('');
  const [stream, setStream] = useState(null);
  const [speechOff, setSpeechOff] = useState(!SR);
  const [alertsOn, setAlertsOn] = useState(true);
  const [banner, setBanner] = useState(null);
  const [leave, setLeave] = useState(false);
  const [fakeSlow, setFakeSlow] = useState(false); // demo switch
  const [reply, setReply] = useState(null); // last reply from the backend answer endpoint
  const trace = useRef([]); // one row per answer, printed as a table when the interview ends
  const voiceRef = useRef(null); // the interviewer-voice <audio> that is playing, so it can be stopped
  const network = useNetwork();
  const [, tick] = useState(0);

  const sRef = useRef(null); sRef.current = s;
  const phaseRef = useRef(phase); phaseRef.current = phase;
  const userRef = useRef(user); userRef.current = user;
  const textRef = useRef(''); textRef.current = `${text} ${interim}`.trim();
  const askToken = useRef(0);
  const camMark = useRef(0);
  const prevPhase = useRef('asking');
  const askedEnd = useRef(0);
  const answerStart = useRef(null);
  const listening = useRef(false);
  const rec = useRef(null);
  const recorder = useRef(null);
  const chunks = useRef([]);
  const clip = useRef(null); // audio-only recorder for the current answer
  const lastAlert = useRef(0);
  const videoRef = useRef(null);
  const cameraRef = useRef(null);
  const streamRef = useRef(null);

  // ---------- load (and recover after a refresh or dropped connection) ----------
  useEffect(() => {
    getInterview(id).then((x) => {
      if (!x || x.userId !== user.id) nav('/dashboard', { replace: true });
      else if (x.status === 'void') nav('/dashboard', { replace: true });
      else if (x.status === 'done') nav(`/interview/report/${id}`, { replace: true });
      else { setS(x); setPhase('ready'); }
    });
  }, [id, user.id, nav]);
  useEffect(() => { if (s && phase !== 'finishing') saveInterview(s); }, [s, phase]);

  // timer runs only while the interview is live
  useEffect(() => {
    if (!['asking', 'answering'].includes(phase)) return undefined;
    const iv = setInterval(() => { setS((p) => ({ ...p, elapsed: p.elapsed + 1 })); tick((n) => n + 1); }, 1000);
    return () => clearInterval(iv);
  }, [phase]);

  useEffect(() => { if (videoRef.current && stream) videoRef.current.srcObject = stream; }, [stream, phase]);
  useEffect(() => { if (phase === 'answering' && !answerStart.current && (text || interim)) answerStart.current = Date.now(); }, [text, interim, phase]);

  // ---------- speech ----------
  const stopListening = useCallback(() => {
    listening.current = false;
    try { rec.current?.stop(); } catch { /* already stopped */ }
    rec.current = null; setInterim('');
  }, []);
  const startListening = useCallback((lang) => {
    if (!SR) return;
    stopListening();
    const r = new SR();
    r.lang = lang === 'bn' ? 'bn-BD' : 'en-US'; r.continuous = true; r.interimResults = true;
    r.onresult = (e) => {
      let fin = ''; let part = '';
      for (let i = e.resultIndex; i < e.results.length; i++) (e.results[i].isFinal ? (fin += `${e.results[i][0].transcript} `) : (part += e.results[i][0].transcript));
      if (fin) setText((p) => `${p} ${fin}`.trim());
      setInterim(part);
    };
    r.onend = () => { if (listening.current) { try { r.start(); } catch { /* browser limits restarts */ } } };
    r.onerror = (e) => { if (['not-allowed', 'service-not-allowed', 'language-not-supported', 'network', 'audio-capture'].includes(e.error)) { listening.current = false; setSpeechOff(true); } };
    rec.current = r; listening.current = true;
    try { r.start(); } catch { setSpeechOff(true); }
  }, [stopListening]);

  const browserSpeak = useCallback((str, lang) => new Promise((resolve) => {
    const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
    const timer = setTimeout(resolve, Math.max(2500, str.length * 90)); // safety net: some browsers never fire "end", and Bangla voices may be missing
    if (!synth) return;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(str);
    u.lang = lang === 'bn' ? 'bn-BD' : 'en-US';
    u.onend = u.onerror = () => { clearTimeout(timer); resolve(); };
    synth.speak(u);
  }), []);

  /** Interviewer voice: the neural-voice MP3 from the speech service when the backend sent one (audioUrl),
   *  otherwise, or if it fails to load or play, the browser's speechSynthesis. */
  const speak = useCallback((str, lang, audioUrl) => {
    if (!audioUrl || typeof Audio === 'undefined') return browserSpeak(str, lang);
    return new Promise((resolve) => {
      let settled = false;
      const a = new Audio(audioUrl);
      voiceRef.current = a;
      const done = (fallback) => {
        if (settled) return;
        settled = true; clearTimeout(timer);
        if (voiceRef.current === a) voiceRef.current = null;
        if (fallback) { console.log('[voice] audio failed, using the browser voice:', audioUrl); browserSpeak(str, lang).then(resolve); } else resolve();
      };
      const timer = setTimeout(() => done(true), 15000); // never loaded (speech service asleep or offline)
      a.onplaying = () => clearTimeout(timer);
      a.onended = () => done(false);
      a.onpause = () => { if (!a.ended) done(false); }; // stopAll() paused it: skipped, paused or left the room
      a.onerror = () => done(true);
      a.play().catch(() => done(true));
    });
  }, [browserSpeak]);

  // ---------- one audio clip per answer (uploaded to the backend when the session has a backendId) ----------
  const startClip = useCallback(() => {
    try { clip.current?.r.stop(); } catch { /* already stopped */ }
    clip.current = null;
    const st = streamRef.current;
    if (!st || !st.getAudioTracks().length || !window.MediaRecorder) return;
    try {
      const r = new MediaRecorder(new MediaStream(st.getAudioTracks()));
      const parts = [];
      r.ondataavailable = (e) => e.data.size && parts.push(e.data);
      clip.current = { r, parts };
      r.start();
    } catch { clip.current = null; }
  }, []);
  /** Stops the current clip and resolves to its audio Blob (or null when nothing was recorded). */
  const endClip = useCallback(() => new Promise((resolve) => {
    const c = clip.current; clip.current = null;
    if (!c || c.r.state === 'inactive') { resolve(null); return; }
    c.r.onstop = () => resolve(c.parts.length ? new Blob(c.parts, { type: c.r.mimeType || 'audio/webm' }) : null);
    try { c.r.stop(); } catch { resolve(null); }
  }), []);

  const ask = useCallback(async (sess, index, keepText = false) => {
    const token = ++askToken.current;
    const q = sess.questions[index];
    if (!keepText) { setText(''); setInterim(''); answerStart.current = null; camMark.current = cameraRef.current?.mark?.() ?? 0; }
    stopListening();
    setPhase('asking');
    await speak(spokenText(q[sess.lang], t('p21.code.say')), sess.lang, sess.voice?.[q.id]); // code reading: voice reads the first line only
    if (token !== askToken.current) return; // skipped, paused or repeated meanwhile
    askedEnd.current = Date.now();
    setPhase('answering');
    startListening(sess.lang);
    startClip();
  }, [speak, startListening, stopListening, startClip]);

  const stopAll = useCallback(() => {
    askToken.current++;
    window.speechSynthesis?.cancel();
    voiceRef.current?.pause();
    stopListening();
  }, [stopListening]);

  useEffect(() => () => {
    askToken.current++;
    window.speechSynthesis?.cancel();
    voiceRef.current?.pause();
    listening.current = false;
    try { rec.current?.stop(); } catch { /* ignore */ }
    try { clip.current?.r.stop(); } catch { /* ignore */ }
    streamRef.current?.getTracks().forEach((x) => x.stop());
    if (recorder.current?.state === 'recording') recorder.current.stop();
  }, []);

  // ---------- start ----------
  const begin = async () => {
    const sess = sRef.current;
    let st = null;
    try { st = await navigator.mediaDevices.getUserMedia({ audio: true, video: !sess.audioOnly }); }
    catch {
      try { st = await navigator.mediaDevices.getUserMedia({ audio: true }); setS((p) => ({ ...p, audioOnly: true })); } // camera refused: audio-only
      catch { setSpeechOff(true); } // no microphone: type answers
    }
    streamRef.current = st; setStream(st);
    if (st && sess.allowRecording && window.MediaRecorder && st.getVideoTracks().length) {
      try { recorder.current = new MediaRecorder(st); recorder.current.ondataavailable = (e) => e.data.size && chunks.current.push(e.data); recorder.current.start(1000); } catch { /* recording is optional */ }
    }
    ask(sess, sess.index);
  };

  // ---------- finish ----------
  const stopRecording = () => new Promise((resolve) => {
    const r = recorder.current;
    if (!r || r.state === 'inactive') { resolve(); return; }
    r.onstop = () => { if (chunks.current.length) recordings.set(id, URL.createObjectURL(new Blob(chunks.current, { type: 'video/webm' }))); resolve(); };
    r.stop();
  });
  const finish = async (sess) => {
    setPhase('finishing'); stopAll(); setLeave(false);
    endClip(); // drop any clip still running (submit() already ended and sent its own)
    await stopRecording();
    streamRef.current?.getTracks().forEach((x) => x.stop());
    const cam = cameraRef.current?.getSummary?.(); // posture / eye contact summary measured on this device
    await finishInterview(cam ? { ...sess, camera: { ...cam, alerts: sess.alerts.filter((a) => a.type === 'sustained') } } : sess);
    // Tell the backend the interview is over and WAIT for it: /finish builds and stores the report, so the results page
    // can fetch GET /reports/{id} straight away. A failure never blocks the user: the local report is already saved above.
    const total = sess.questions.length;
    const answered = sess.answers.length;
    if (trace.current.length) console.table(trace.current);
    if (sess.backendId) {
      const byBackend = trace.current.length > 0 && trace.current[trace.current.length - 1].backendDone === true;
      console.log(`[verify step 7] ${byBackend && answered === total ? 'PASS' : 'INFO'} | ${byBackend ? `backend said done=true after answer ${answered}/${total}, then /finish was called` : `interview ended before the backend said done (answered ${answered}/${total}: time ran out or End was pressed)`}`);
      let r = null;
      try { r = await finishBackendSession(sess.backendId); } catch (e) { console.log('[verify finish] ERROR', e); }
      // History and analytics read the saved report, so give it the same score the results page shows.
      if (r?.overall != null) await syncBackendScore(sess.userId, sess.id, r.overall);
      console.log(`[verify finish] ${r ? 'PASS' : 'FAIL'} | /finish ${r ? `returned a report with ${r.answers?.length} answers (overall ${r.overall})` : 'did not answer: the results page will show an error with a Retry button instead of a score'}`, r);
    } else console.log('[verify] no backend session for this interview: the whole interview ran on the local list (check the [session] start line above for the reason)');
    setUser(await earnCoins(userRef.current, 'interview', COIN_RULES.interviewSession, 'Mock interview completed', 'interview_first'));
    nav(`/interview/report/${id}`, { replace: true, state: { justFinished: true } });
  };

  // ---------- weak connection (NFR 6.2): drop the video, keep the microphone ----------
  const goAudioOnly = async () => {
    await stopRecording(); // keeps what was recorded so far
    const current = streamRef.current;
    current?.getVideoTracks().forEach((x) => x.stop());
    const audio = new MediaStream(current?.getAudioTracks() || []);
    streamRef.current = audio; setStream(audio); setBanner(null);
    setS((p) => ({ ...p, audioOnly: true }));
  };

  // ---------- answer / controls ----------
  const submit = async (skipped = false) => {
    const sess = sRef.current;
    if (['finishing', 'checking'].includes(phaseRef.current)) return;
    stopAll();
    const clipDone = endClip(); // stops this answer's clip; resolves to its audio Blob
    const full = skipped ? '' : textRef.current;
    const now = Date.now();
    const started = answerStart.current ?? now;
    const q = sess.questions[sess.index];
    const answer = { qid: q.id, question: q, text: full, skipped: skipped || !full, speakSec: full ? Math.max(1, (now - started) / 1000) : 0, delaySec: full ? Math.round((started - askedEnd.current) / 1000) : 0 };
    // No local follow-up questions: the list is fixed by the interview plan (4 / 6 / 9 questions).
    let questions = sess.questions;
    let next = sess.index + 1;
    let backendId = sess.backendId;
    let backendDone = null;
    let voice = sess.voice || {};
    const row = { n: sess.index + 1, asked: q.id, backendNext: '-', matchesLocal: '-', backendDone: '-' };

    if (backendId) { // the server decides what comes next
      setPhase('checking');
      const blob = await clipDone;
      const cam = cameraRef.current?.getSummary?.(camMark.current);
      const pct = (n) => (typeof n === 'number' ? Math.max(0, Math.min(100, Math.round(n))) : undefined);
      const posture = cam ? { upright_pct: pct(cam.postureGoodPct), eye_contact_pct: pct(cam.eyeContactPct), fidget_count: cam.fidgetCount, seconds: cam.seconds } : null;
      const r = await sendBackendAnswer(backendId, skipped ? null : blob, { language: sess.lang, questionIndex: sess.index, posture, skipped });
      if (!r) { // upload failed: keep going on the local list
        console.log(`[verify step 6] FAIL | answer ${sess.index + 1}: no reply from the backend -> continuing on the local list`);
        backendId = null; row.backendNext = 'NO REPLY';
      } else {
        if (!skipped) {
          setReply(r);
          const stub = /^This is a stub transcript/.test(r.transcript || '');
          const tag = stub ? 'STUB' : r.transcript ? 'PASS' : 'EMPTY';
          console.log(`[verify step 5] ${tag} | ${stub ? 'backend sent the fixed demo transcript: speech-to-text is not running (check the [stt] lines in the backend terminal)' : r.transcript ? 'real transcript from the backend' : 'no speech detected in this answer'} | "${(r.transcript || '').slice(0, 80)}" | score ${r.score?.overall}/5 | ${r.speech_metrics?.word_count} words, ${r.speech_metrics?.wpm ?? '-'} wpm, ${r.speech_metrics?.filler_count} fillers, ${r.speech_metrics?.pause_count} pauses`);
        }
        if (r.next_question?.id && r.next_audio_url) voice = { ...voice, [r.next_question.id]: r.next_audio_url };
        backendDone = r.done === true;
        row.backendDone = backendDone; row.backendNext = r.done ? '(done)' : r.next_question?.id ?? '(none)';
        if (r.done) {
          next = questions.length; // step 7: the backend says that was the last question
          row.matchesLocal = sess.index + 1 >= questions.length;
          console.log(`[verify step 7] ${row.matchesLocal ? 'PASS' : 'FAIL'} | backend done=true after answer ${sess.index + 1}/${questions.length}${row.matchesLocal ? '' : ' (the local list still had more questions)'}`);
        } else if (r.next_question) {
          let at = questions.findIndex((x) => x.id === r.next_question.id); // step 6: follow the backend's next_question
          if (at < 0 && r.next_question.source === 'ai') { // a follow-up the server just made from this answer: ask it next
            const fq = r.next_question;
            questions = [...questions.slice(0, sess.index + 1), { id: fq.id, kind: 'followup', en: fq.text, bn: fq.text, reason: fq.reason, model: { en: fq.model_answer || '', bn: fq.model_answer || '' }, keys: { en: [], bn: [] } }, ...questions.slice(sess.index + 1)];
            at = sess.index + 1;
          }
          row.matchesLocal = at === sess.index + 1;
          if (at >= 0) next = at;
          // difficulty progression: the server may have reworded the "why this question" line (harder / easier after this answer)
          if (at >= 0 && r.next_question.reason) questions = questions.map((x, i) => (i === at ? { ...x, reason: r.next_question.reason } : x));
          console.log(`[verify step 6] ${row.matchesLocal ? 'PASS' : 'FAIL'} | answer ${sess.index + 1}: backend next_question = ${r.next_question.id}${at < 0 ? ' (not in the local list, kept local order)' : ` -> asking list item ${at + 1}/${questions.length}`}`);
        } else console.log('[verify step 6] FAIL | backend sent neither next_question nor done=true');
      }
    }
    if (phaseRef.current === 'finishing') return; // End was pressed while the server was still checking
    trace.current.push({ ...row, backendDone: backendDone ?? row.backendDone });

    const updated = { ...sess, backendId, voice, answers: [...sess.answers, answer], questions, index: next };
    setS(updated);
    if (next >= questions.length || updated.elapsed >= updated.minutes * 60) { finish(updated); return; }
    ask(updated, next);
  };
  const repeat = () => { const sess = sRef.current; askToken.current++; ask(sess, sess.index, true); };
  const pause = () => { prevPhase.current = phaseRef.current; stopAll(); setPhase('paused'); };
  const resume = () => { const sess = sRef.current; if (prevPhase.current === 'answering') { setPhase('answering'); startListening(sess.lang); } else ask(sess, sess.index, true); };

  // ---------- posture alerts ----------
  const detect = (type, fromDemo = false) => {
    setS((p) => ({ ...p, alerts: [...p.alerts, { type, at: p.elapsed, q: p.index }] }));
    const now = Date.now();
    if (alertsOn && now - lastAlert.current > ALERT_GAP_MS) {
      lastAlert.current = now; setBanner(type);
      setTimeout(() => setBanner(null), 5000);
    } else if (alertsOn && fromDemo) toast(t('p3.room.limited'));
  };
  // 10 seconds of continuous poor posture: always show this one (it is not held back by the 20 s rate limit)
  const sustainedAlert = () => {
    setS((p) => ({ ...p, alerts: [...p.alerts, { type: 'sustained', at: p.elapsed, q: p.index }] }));
    if (alertsOn) { lastAlert.current = Date.now(); setBanner('sustained'); setTimeout(() => setBanner(null), 8000); }
  };
  const posture = useCameraMonitor(videoRef, {
    enabled: !!stream && !!s && !s.audioOnly && ['asking', 'answering', 'paused'].includes(phase),
    active: ['asking', 'answering'].includes(phase),
  }, sustainedAlert);
  cameraRef.current = posture;
  // Remember (in the saved session) that the detector really ran, so the report can say "not measured" instead of a false 100%.
  useEffect(() => { if (posture.status === 'on') setS((p) => (p && !p.postureOk ? { ...p, postureOk: true } : p)); }, [posture.status]);

  if (!s || phase === 'loading') return <Loading />;
  if (phase === 'finishing') return <div className="center-screen stack" style={{ textAlign: 'center' }}><span className="spinner" /><p role="status">{t('p3.room.finishing')}</p></div>;

  const q = s.questions[s.index];
  const remaining = s.minutes * 60 - s.elapsed;
  // Total shown to the candidate: the planned questions plus the follow-ups the server will add (not for the offline demo or a local-only run).
  const mainCount = s.demo || !s.backendId ? s.questions.length : Math.max(s.questions.length, plannedTotal(s.minutes));
  const showBox = s.subtitles || speechOff;
  const live = (() => {
    const n = words(textRef.current);
    const secs = answerStart.current ? (Date.now() - answerStart.current) / 1000 : 0;
    const raw = secs > 4 && n > 3 ? Math.round(n / (secs / 60)) : null;
    const wpm = raw && raw <= 300 ? raw : null;
    const list = s.lang === 'bn' ? FILLERS_BN : FILLERS_EN;
    const low = ` ${textRef.current.toLowerCase()} `;
    const fillers = list.reduce((a, f) => a + (low.match(new RegExp(`(?<![\\p{L}])${f}(?![\\p{L}])`, 'gu')) || []).length, 0);
    return { n, wpm, fillers };
  })();
  const mascot = phase === 'asking' ? 'speaking' : phase === 'answering' ? 'listening' : 'idle';

  if (phase === 'ready') return (
    <div className="room"><div className="narrow stack" style={{ padding: '3rem 0', color: '#fff' }}>
      <Mascot state="idle" size={140} />
      <h1 style={{ fontSize: 'var(--step-3)' }}>{s.index > 0 ? t('p3.room.welcomeback', { n: s.index + 1 }) : t('p3.room.ready')}</h1>
      <p>{t('p3.room.ready.p', { n: mainCount, m: s.minutes })}</p>
      {!SR && <div className="panel rule" style={{ color: 'var(--ink)' }}>{t('p3.room.nosr')}</div>}
      <div className="panel rule" style={{ color: 'var(--ink)' }}>{t('p3.room.novoice')}</div>
      <Button onClick={begin}>{s.index > 0 ? t('p3.room.resume') : t('p3.room.begin')}</Button>
    </div></div>
  );

  return (
    <div className="room">
      <header className="room-top">
        <strong>{t('p3.room.title')}</strong>
        <span>{t('mcq.qof', { i: Math.min(s.index + 1, mainCount), n: mainCount })}</span>
        <span className={`timer ${remaining < 60 ? 'low' : ''}`} aria-label={t('mcq.time')}>{fmt(remaining)}</span>
        <Button size="small" variant="secondary" style={{ background: 'transparent', color: '#fff', borderColor: '#fff' }} onClick={() => setLeave(true)}>{t('p3.room.end')}</Button>
      </header>

      {network === 'offline' && <div className="net-banner" role="alert">{t('p8.net.offline')}</div>}
      {(network === 'slow' || fakeSlow) && network !== 'offline' && !s.audioOnly && (
        <div className="net-banner row between" role="alert"><span>{t('p8.net.slow')}</span><Button size="small" onClick={goAudioOnly}>{t('p8.net.switch')}</Button></div>
      )}

      <div className={`room-main ${phase === 'paused' ? 'paused' : ''}`}>
        <section className="room-stage" aria-live="polite">
          <Mascot state={mascot} />
          <Badge tone={phase === 'asking' ? 'amber' : ''}>{phase === 'asking' ? t('p3.room.speaking') : t('p3.room.yourturn')}</Badge>
          {s.subtitles ? <QuestionText className="caption" as="p" text={q[s.lang]} /> : (
            <>
              <p className="caption muted">{t('p3.room.subsoff')}</p>
              <CodeBlock text={q[s.lang]} />
            </>
          )}
          {q.reason && <p className="caption muted" style={{ fontSize: '.85rem' }}>{t('p20.room.why')} {q.reason}</p>}
          {q.kind === 'followup' && <Badge>{t('p3.room.followup')}</Badge>}
          {q.kind === 'github' && <Badge>{s.lang === 'bn' ? 'আপনার GitHub থেকে' : 'From your GitHub'}: {q.github?.repo}</Badge>}
        </section>

        <aside className="room-side">
          <div className="selfview">
            {stream && !s.audioOnly ? <video ref={videoRef} autoPlay muted playsInline aria-label={t('p3.room.you')} /> : <p>{t('p3.room.audioonly')}</p>}
            {banner && <div className="posture-alert" role="status">{t(`p3.alert.${banner}`)}</div>}
          </div>
          <div className="panel room-pace">
            <strong>{t('p3.room.pace')}</strong>
            <div className="row between"><span>{t('p3.room.wpm')}</span><b>{live.wpm ?? '-'}</b></div>
            <div className="row between"><span>{t('p3.room.fillers')}</span><b>{live.fillers}</b></div>
            <div className="row between"><span>{t('p3.room.words')}</span><b>{live.n}</b></div>
            {live.wpm && <p className="muted" style={{ margin: 0 }}>{live.wpm < 90 ? t('p3.pace.slow') : live.wpm > 180 ? t('p3.pace.fast') : t('p3.pace.good')}</p>}
          </div>
          {reply && (
            <div className="panel" role="status">
              <strong>Server reply</strong>
              <p className="muted" style={{ margin: '.4rem 0' }}>{reply.transcript}</p>
              <div className="row between"><span>Score</span><b>{reply.score?.overall}/5</b></div>
              <div className="row between"><span>Server pace</span><b>{reply.speech_metrics?.wpm ?? '-'} wpm</b></div>
              <div className="row between"><span>Server fillers</span><b>{reply.speech_metrics?.filler_count ?? '-'}</b></div>
              <p className="muted" style={{ margin: 0 }}>{reply.score?.feedback}</p>
            </div>
          )}
          <label className="check"><input type="checkbox" checked={alertsOn} onChange={(e) => setAlertsOn(e.target.checked)} /><span>{t('p3.room.alerts')}</span></label>
          {!s.audioOnly && stream && (
            <div className="row between posture-status" role="status">
              <span>{t(`p7.pose.${posture.status}`)}</span>
              {posture.status === 'on' && <button className="btn small secondary" onClick={posture.recalibrate}>{t('p7.pose.recal')}</button>}
            </div>
          )}
          {!s.audioOnly && stream && posture.status === 'on' && posture.live && (
            <div className="cam-live" role="status">
              {posture.live.posture && <span className={`cam-chip ${posture.live.posture}`}>{t(`p18.posture.${posture.live.posture}`)}{posture.live.issue ? ` · ${t(`p18.issue.${posture.live.issue}`)}` : ''}</span>}
              <span className={`cam-chip ${posture.live.eyeContact ? 'good' : 'normal'}`}>{t(posture.live.eyeContact ? 'p18.eye.yes' : 'p18.eye.no')}</span>
              {posture.live.smiling && <span className="cam-chip good">{t('p18.smile')}</span>}
            </div>
          )}
          {!s.audioOnly && (
            <details className="panel" style={{ padding: '.8rem 1rem' }}>
              <summary>{t('p3.room.demo')}</summary>
              <p className="muted" style={{ fontSize: '.85rem' }}>{t('p3.room.demo.p')}</p>
              <div className="row">{POSTURE_EVENTS.map((e) => <Button key={e} size="small" variant="secondary" onClick={() => detect(e, true)}>{t(`p3.demo.${e}`)}</Button>)}
                <Button size="small" variant="secondary" onClick={() => setFakeSlow(true)}>{t('p8.net.demo')}</Button></div>
            </details>
          )}
        </aside>
      </div>

      <section className="room-answer">
        {showBox && (
          <>
            <label htmlFor="ans" className="sr-only">{t('p3.room.answer')}</label>
            <textarea id="ans" className="textarea" rows={4} disabled={phase !== 'answering'} placeholder={speechOff ? t('p3.room.type') : t('p3.room.speak')}
              value={`${text}${interim ? `${text ? ' ' : ''}${interim}` : ''}`} onChange={(e) => { setText(e.target.value); setInterim(''); }} />
          </>
        )}
        <div className="row">
          <Button variant="secondary" onClick={repeat} disabled={['paused', 'checking'].includes(phase)}>{t('p3.room.repeat')}</Button>
          <Button variant="secondary" onClick={() => submit(true)} disabled={['paused', 'checking'].includes(phase)}>{t('p3.room.skip')}</Button>
          {phase === 'paused' ? <Button onClick={resume}>{t('mcq.resume')}</Button> : <Button variant="secondary" onClick={pause} disabled={phase === 'checking'}>{t('mcq.pause')}</Button>}
          <Button onClick={() => submit(false)} disabled={phase !== 'answering'} style={{ marginLeft: 'auto' }}>{s.index + 1 >= mainCount ? t('mcq.finish') : t('p3.room.done')}</Button>
        </div>
        {phase === 'paused' && <p role="status">{t('mcq.paused.p')}</p>}
        {phase === 'checking' && <p role="status">Checking your answer…</p>}
        {remaining <= 0 && <p role="status" style={{ color: '#ffb3ac' }}>{t('p3.room.timeup')}</p>}
      </section>

      {leave && (
        <Modal title={t('p3.room.end.h')} onClose={() => setLeave(false)}
          actions={<><Button variant="secondary" onClick={() => setLeave(false)}>{t('common.cancel')}</Button><Button variant="danger" onClick={() => finish(sRef.current)}>{t('p3.room.end.cta')}</Button></>}>
          <p>{t('p3.room.end.p')}</p>
        </Modal>
      )}
    </div>
  );
}
