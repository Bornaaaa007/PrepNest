import { useMemo, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { isStudent } from '../api/viva';
import { basics, basicsDomains } from '../data/basics';
import { crossFieldDomain, findDesignation, findMajor } from '../data/catalog';
import { gradeBasics } from '../api/part3';
import { Badge, Button, ProgressBar } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';
import RichText from '../components/RichText';

// Optional basics quiz (requirements 4.4, FR-4.3). Offered when the profile shows a gap for the target role.
export default function Readiness() {
  const { t, tr } = useI18n();
  const { user, update } = useAuth();
  const nav = useNavigate();
  const prep = user.prep;
  const domain = prep ? (prep.fit === 'gap' ? 'tech' : crossFieldDomain(prep.major, prep.designation)) : null; // profile gap (FR-4.3), or an older major/designation mismatch
  const [phase, setPhase] = useState('intro'); // intro | quiz | result
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState({});
  const result = useMemo(() => (phase === 'result' ? gradeBasics(domain, answers) : null), [phase, domain, answers]);
  if (isStudent(user) || !domain) return <Navigate to={isStudent(user) ? '/dashboard' : '/onboarding'} replace />;

  const qs = basics[domain];
  const q = qs[i];
  const des = findDesignation(prep.employer, prep.designation);
  const major = findMajor(prep.major);
  const proceed = async (readiness) => { await update({ prep: { ...prep, readiness } }); nav('/onboarding', { state: { step: 5 } }); };
  const next = () => (i + 1 < qs.length ? setI(i + 1) : setPhase('result'));

  if (phase === 'intro') return (
    <div className="page narrow stack">
      <Badge tone="amber">{t('p3.rd.badge')}</Badge>
      <h1 style={{ fontSize: 'var(--step-3)' }}>{t('p3.rd.h')}</h1>
      <p>{t('p3.rd.p', { major: tr(major), des: tr(des) })}</p>
      <div className="panel rule"><strong>{tr(basicsDomains[domain])}</strong><p style={{ margin: '.3rem 0 0' }}>{t('p3.rd.info', { n: qs.length })}</p></div>
      <div className="row">
        <Button onClick={() => setPhase('quiz')}>{t('p3.rd.start')}</Button>
        <Button variant="ghost" onClick={() => proceed({ level: 'skipped', domain, at: Date.now() })}>{t('p3.rd.skip')}</Button>
      </div>
    </div>
  );

  if (phase === 'quiz') {
    const picked = answers[q.id];
    return (
      <div className="page narrow stack">
        <div className="row between"><strong>{t('mcq.qof', { i: i + 1, n: qs.length })}</strong><Badge>{q.topic}</Badge></div>
        <ProgressBar value={i + 1} max={qs.length} label={t('mcq.qof', { i: i + 1, n: qs.length })} />
        <div className="qtext"><RichText>{q.text}</RichText></div>
        <div role="radiogroup" aria-label={q.text}>
          {q.options.map((o, k) => (
            <button key={k} role="radio" aria-checked={picked === k} className={`opt ${picked === k ? 'picked' : ''}`} onClick={() => setAnswers({ ...answers, [q.id]: k })}>
              <span className="key">{'ABCD'[k]}</span><span><RichText>{o}</RichText></span>
            </button>
          ))}
        </div>
        <div className="row between">
          <Button variant="ghost" disabled={i === 0} onClick={() => setI(i - 1)}>{t('mcq.prev')}</Button>
          <Button disabled={picked === undefined} onClick={next}>{i + 1 === qs.length ? t('mcq.finish') : t('mcq.next')}</Button>
        </div>
      </div>
    );
  }

  const tone = { ready: '', needs: 'amber', not: 'red' }[result.level];
  return (
    <div className="page narrow stack">
      <div className="panel lift">
        <Badge tone={tone}>{t(`p3.rd.level.${result.level}`)}</Badge>
        <h1 style={{ fontSize: 'var(--step-3)', marginTop: '.6rem' }}>{result.correct}/{result.total}</h1>
        <p>{t(`p3.rd.msg.${result.level}`)}</p>
        {result.weakTopics.length > 0 && (<><strong>{t('p3.rd.study')}</strong><div className="chips" style={{ marginTop: '.5rem' }}>{result.weakTopics.map((w) => <span key={w} className="chip">{w}</span>)}</div></>)}
      </div>
      <h3>{t('res.review')}</h3>
      {qs.map((x) => (
        <div key={x.id} className="review-item">
          <strong><RichText>{x.text}</RichText></strong>
          <p style={{ margin: '.3rem 0' }}>{t('res.yours')}: {x.options[answers[x.id]]} {answers[x.id] === x.answer ? <Badge>{t('res.correct')}</Badge> : <Badge tone="red">{t('res.wrong')}</Badge>}</p>
          {answers[x.id] !== x.answer && <p style={{ margin: 0 }}>{t('res.right')}: {x.options[x.answer]}</p>}
          <p className="muted" style={{ margin: '.3rem 0 0' }}><RichText>{x.explanation}</RichText></p>
        </div>
      ))}
      <p className="muted">{t('p3.rd.adjust')}</p>
      <div className="row">
        <Button onClick={() => proceed(result)}>{t('p3.rd.continue')}</Button>
        <Button variant="secondary" onClick={() => { setAnswers({}); setI(0); setPhase('quiz'); }}>{t('p3.rd.retake')}</Button>
      </div>
    </div>
  );
}
