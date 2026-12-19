import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import * as api from '../api';
import { earnCoins, COIN_RULES } from '../api/part3';
import { Button, Field, Loading, Logo, Modal } from '../components/ui';
import ReportModal from '../components/ReportModal';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';
import RichText from '../components/RichText';
import { isWritten } from '../data/questionTypes';
import { gradeWritten } from '../api/written';

const fmt = (sec) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

export default function McqSession() {
  const { id } = useParams();
  const { t } = useI18n();
  const { user, setUser } = useAuth();
  const nav = useNavigate();
  const [s, setS] = useState(null);
  const [paused, setPaused] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [leave, setLeave] = useState(false);
  const [report, setReport] = useState(false);
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const ready = !!s;

  useEffect(() => {
    api.getSession(id).then((x) => {
      if (!x || x.userId !== user.id) nav('/dashboard', { replace: true });
      else if (x.status === 'void') nav('/dashboard', { replace: true });
      else if (x.status === 'done') nav(`/practice/result/${id}`, { replace: true });
      else setS(x);
    });
  }, [id, user.id, nav]);

  // timer (stops while paused or submitting)
  useEffect(() => {
    if (!ready || paused) return undefined;
    const iv = setInterval(() => setS((p) => (submitting.current ? p : { ...p, elapsed: p.elapsed + 1 })), 1000);
    return () => clearInterval(iv);
  }, [ready, paused]);

  // persist so the user can resume after a refresh or dropped connection
  useEffect(() => { if (s) api.saveSession(s); }, [s]);

  const submit = useCallback(async (session) => {
    if (submitting.current) return;
    submitting.current = true; setBusy(true);
    await api.submitSession(session);
    if (!session.retry) setUser(await earnCoins(user, 'mcq', COIN_RULES.mcqSession, 'MCQ session completed', 'mcq_first')); // coins for finishing a session
    nav(`/practice/result/${session.id}`, { replace: true });
  }, [nav, user, setUser]);

  const left = s?.durationSec ? s.durationSec - s.elapsed : null;
  useEffect(() => { if (s && left !== null && left <= 0) submit(s); }, [left, s, submit]);

  const q = s ? api.getQuestion(s.ids[s.index]) : null;
  const picked = s && q ? s.answers[q.id] : undefined;
  const instant = s && s.mode !== 'exam';
  const written = !!q && isWritten(q);
  const checked = !!q && (s.checked || []).includes(q.id); // practice: learner pressed "Check answer"
  const locked = instant && picked !== undefined && !written;
  const grade = written && checked ? gradeWritten(q, picked) : null;

  const choose = useCallback((i) => {
    setS((p) => {
      const cur = api.getQuestion(p.ids[p.index]);
      if (p.mode !== 'exam' && p.answers[cur.id] !== undefined) return p;
      return { ...p, answers: { ...p.answers, [cur.id]: i } };
    });
  }, []);
  const write = (text) => setS((p) => {
    const cur = api.getQuestion(p.ids[p.index]);
    if ((p.checked || []).includes(cur.id)) return p; // locked once checked
    const answers = { ...p.answers };
    if (text.trim()) answers[cur.id] = text; else delete answers[cur.id];
    return { ...p, answers };
  });
  const check = () => setS((p) => ({ ...p, checked: [...(p.checked || []), q.id] }));
  const go = (i) => setS((p) => ({ ...p, index: Math.max(0, Math.min(p.ids.length - 1, i)) }));
  const toggleMark = () => setS((p) => ({ ...p, marked: p.marked.includes(q.id) ? p.marked.filter((x) => x !== q.id) : [...p.marked, q.id] }));

  useEffect(() => {
    const onKey = (e) => {
      if (paused || confirm || report || leave || e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      const k = 'abcd'.indexOf(e.key.toLowerCase());
      if (k >= 0) choose(k);
      if (e.key === 'ArrowRight') setS((p) => ({ ...p, index: Math.min(p.ids.length - 1, p.index + 1) }));
      if (e.key === 'ArrowLeft') setS((p) => ({ ...p, index: Math.max(0, p.index - 1) }));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [paused, confirm, report, leave, choose]);

  if (!s || !q) return <Loading />;
  const answered = Object.keys(s.answers).length;
  const unanswered = s.ids.length - answered;
  const last = s.index === s.ids.length - 1;

  return (
    <>
      <header className="mcq-top">
        <div className="container">
          <div className="row"><Logo to="/dashboard" /><span className="badge">{t(`mode.${s.mode}`)}</span></div>
          <div className={`timer ${left !== null && left < 60 ? 'low' : ''}`} aria-label={t('mcq.time')}>
            {left !== null ? fmt(Math.max(left, 0)) : fmt(s.elapsed)}
          </div>
          <div className="row">
            <Button size="small" variant="secondary" onClick={() => setPaused(true)} style={{ color: '#fff', borderColor: '#fff' }}>{t('mcq.pause')}</Button>
            <Button size="small" variant="danger" onClick={() => setLeave(true)}>{t('mcq.exit')}</Button>
          </div>
        </div>
      </header>

      <div className="container mcq-layout">
        <section className={paused ? 'paused' : ''} aria-live="polite">
          <div className="row between" style={{ marginBottom: '.8rem' }}>
            <span className="muted">{t('mcq.qof', { i: s.index + 1, n: s.ids.length })} · {q.subject}</span>
            {s.negative && !written && <span className="badge red">{t('mcq.neg')}</span>}
          </div>
          <div className="panel">
            <div className={`qtext ${q.lang}`}><RichText>{q.text}</RichText></div>
            {q.credit && <small className="muted">{t('p15.credit.by', { n: q.credit })}</small>}
            {written ? (
              <div className="stack">
                <Field as="textarea" rows={q.type === 'open' ? 9 : 5} label={t('p14.answer')} hint={t(`p14.hint.${q.type}`)} value={picked || ''} disabled={checked} onChange={(e) => write(e.target.value)} />
                {instant && !checked && <div><Button size="small" disabled={!picked} onClick={check}>{t('p14.check')}</Button></div>}
                {grade && (
                  <div className="explain" role="status">
                    <strong>{t(`p14.verdict.${grade.verdict}`)} · {grade.score}/100</strong>
                    <ul style={{ margin: '.4rem 0', paddingLeft: '1.2rem' }}>{grade.criteria.map((c) => <li key={c.text}>{c.met ? '✓' : '✗'} {c.text}</li>)}</ul>
                    <p style={{ margin: 0 }}><b>{t('p13.reference')}:</b> <RichText>{q.reference}</RichText></p>
                  </div>
                )}
              </div>
            ) : q.options.map((o, i) => {
              const cls = locked ? (i === q.answer ? 'right' : picked === i ? 'wrong' : '') : picked === i ? 'picked' : '';
              return (
                <button key={i} className={`opt ${cls}`} onClick={() => choose(i)} disabled={locked} aria-pressed={picked === i}>
                  <span className="key">{'ABCD'[i]}</span><span><RichText>{o}</RichText></span>
                </button>
              );
            })}
            {locked && (
              <div className="explain" role="status">
                <strong>{picked === q.answer ? t('mcq.correct') : t('mcq.wrong')}</strong> <RichText>{q.explanation}</RichText>
              </div>
            )}
          </div>
          <div className="row between" style={{ marginTop: '1rem' }}>
            <div className="row">
              <Button variant="secondary" onClick={() => go(s.index - 1)} disabled={s.index === 0}>{t('mcq.prev')}</Button>
              <Button variant="secondary" onClick={toggleMark}>{s.marked.includes(q.id) ? t('mcq.unmark') : t('mcq.mark')}</Button>
              <Button variant="ghost" size="small" onClick={() => setReport(true)}>{t('report.h')}</Button>
            </div>
            {last ? <Button onClick={() => setConfirm(true)}>{t('mcq.finish')}</Button> : <Button onClick={() => go(s.index + 1)}>{t('mcq.next')}</Button>}
          </div>
        </section>

        <aside className="navigator panel">
          <h3>{t('mcq.nav')}</h3>
          <div className="grid-q">
            {s.ids.map((qid, i) => (
              <button key={qid} onClick={() => go(i)} aria-label={`${t('mcq.q')} ${i + 1}`}
                className={`${s.answers[qid] !== undefined ? 'answered' : ''} ${s.marked.includes(qid) ? 'marked' : ''} ${i === s.index ? 'current' : ''}`}>{i + 1}</button>
            ))}
          </div>
          <div className="legend"><span>● {t('mcq.legend.a')}</span><span>◻ {t('mcq.legend.m')}</span></div>
          <p className="muted" style={{ marginTop: '.8rem', fontSize: '.85rem' }}>{t('mcq.progress', { a: answered, n: s.ids.length })}</p>
          <Button block variant="secondary" onClick={() => setConfirm(true)}>{t('mcq.submit')}</Button>
        </aside>
      </div>

      {paused && (
        <Modal title={t('mcq.paused')} actions={<Button onClick={() => setPaused(false)}>{t('mcq.resume')}</Button>}>
          <p>{t('mcq.paused.p')}</p>
        </Modal>
      )}
      {confirm && (
        <Modal title={t('mcq.submit.h')} onClose={() => setConfirm(false)}
          actions={<><Button variant="secondary" onClick={() => setConfirm(false)}>{t('mcq.keep')}</Button><Button loading={busy} onClick={() => submit(s)}>{t('mcq.submit')}</Button></>}>
          <p>{unanswered > 0 ? t('mcq.submit.un', { n: unanswered }) : t('mcq.submit.all')}</p>
          {s.marked.length > 0 && <p>{t('mcq.submit.marked', { n: s.marked.length })}</p>}
        </Modal>
      )}
      {leave && (
        <Modal title={t('mcq.exit.h')} onClose={() => setLeave(false)}
          actions={<><Button variant="secondary" onClick={() => setLeave(false)}>{t('mcq.keep')}</Button><Button variant="danger" onClick={() => nav('/dashboard')}>{t('mcq.exit')}</Button></>}>
          <p>{t('mcq.exit.p')}</p>
        </Modal>
      )}
      {report && <ReportModal qid={q.id} onClose={() => setReport(false)} />}
    </>
  );
}
