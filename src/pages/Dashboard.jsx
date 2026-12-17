import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import * as api from '../api';
import { listInterviews } from '../api/part3';
import Usage from '../components/Usage';
import RewardCard from '../components/RewardCard';
import { Badge, Button, EmptyState, Loading, ProgressBar } from '../components/ui';
import { findDesignation, findEmployer } from '../data/catalog';
import { available, orgAllowance } from '../api/quota';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';
import { isStudent } from '../api/viva';
import '../styles/home.css';

export default function Dashboard() {
  const { t, tr } = useI18n();
  const { user } = useAuth();
  const [results, setResults] = useState(null);
  const [mistakes, setMistakes] = useState(0);
  const [active, setActive] = useState(null);
  const [interviews, setInterviews] = useState([]);
  useEffect(() => {
    api.listResults(user.id).then(setResults);
    api.getMistakes(user.id).then((m) => setMistakes(m.length));
    api.findActiveSession(user.id).then(setActive);
    listInterviews(user.id).then(setInterviews);
  }, [user.id]);
  if (!results) return <Loading />;

  const real = results.filter((r) => !r.retry);
  const emp = findEmployer(user.prep.employer);
  const des = findDesignation(user.prep.employer, user.prep.designation);
  const out = available(user, 'mcq') <= 0;
  const pool = orgAllowance(user);
  const student = isStudent(user);
  const speak = student ? tr({ en: 'Course viva', bn: 'কোর্স ভাইভা' }) : t('p3.dash.interview');
  const trend = real.slice(0, 8).reverse().map((r) => Math.round((r.correct / r.total) * 100));

  return (
    <div className="page container stack">
      <div className="row between">
        <div>
          <h1 style={{ fontSize: 'var(--step-3)', marginBottom: '.2rem' }}>{t('dash.hi', { name: user.name.split(' ')[0] })}</h1>
          <p className="muted" style={{ margin: 0 }}>{!student && <>{t('dash.target')}: <strong>{tr(emp)} · {tr(des)}</strong> <Link to="/onboarding">{t('dash.change')}</Link></>}</p>
        </div>
        <div className="row"><Button to={out ? '/pricing' : '/practice/setup'}>{t('dash.start')}</Button><Button to="/interview/setup" variant="secondary">{speak}</Button></div>
      </div>

      {active && (
        <div className="panel rule row between">
          <strong>{t('dash.resume')}</strong>
          <Button to={`/practice/session/${active.id}`} size="small">{t('dash.resume.cta')}</Button>
        </div>
      )}

      <Usage user={user} />

      <div className="kpis">
        <div className={`stat ${out ? 'warn' : ''}`}><b>{available(user, 'mcq')}</b>{t('dash.q.mcq')}</div>
        <div className="stat"><b>{available(user, 'interview')}</b>{t('dash.q.interview')}</div>
        <div className="stat"><b>{mistakes}</b><Link to="/practice/mistakes">{t('dash.mistakes')}</Link></div>
        <div className="stat"><b>{trend.length ? `${Math.round(trend.reduce((a, b) => a + b, 0) / trend.length)}%` : '-'}</b>{tr({ en: 'Recent MCQ accuracy', bn: 'সাম্প্রতিক এমসিকিউ নির্ভুলতা' })}</div>
      </div>
      {out && <div className="panel rule"><strong>{t('dash.out')}</strong> <Link to="/pricing">{t('nav.pricing')}</Link></div>}

      <div className="dashgrid">
      <div className="stack">
      <div className="panel">
        <h3>{tr({ en: 'MCQ accuracy, last sessions', bn: 'সাম্প্রতিক সেশনের নির্ভুলতা' })}</h3>
        {trend.length ? <div className="trend" role="img" aria-label={trend.map((v) => `${v}%`).join(', ')}>{trend.map((v, n) => <i key={n} title={`${v}%`} style={{ height: `${Math.max(v, 3)}%` }} />)}</div> : <p className="muted">{t('dash.empty.p')}</p>}
      </div>
      <h2 style={{ fontSize: 'var(--step-2)' }}>{t('p3.dash.interviews')}</h2>
      {interviews.length === 0 ? (
        <EmptyState title={t('p3.dash.int.empty')} text={t('p3.dash.int.empty.p')} action={<Button to="/interview/setup">{t('p3.dash.interview')}</Button>} />
      ) : (
        <div className="scroll-x"><table className="table">
          <thead><tr><th>{t('res.date')}</th><th>{t('p3.dash.role')}</th><th>{t('p3.rep.lang')}</th><th>{t('res.score')}</th><th>{t('p3.rep.tech')}</th><th /></tr></thead>
          <tbody>{interviews.slice(0, 5).map((r) => (
            <tr key={r.id}><td>{new Date(r.finishedAt).toLocaleDateString()}</td><td>{tr(findDesignation(r.employer, r.designation)) || '-'}</td><td>{r.lang === 'bn' ? 'বাংলা' : 'English'}</td><td>{r.overall}/100</td><td>{r.tech.correct}/{r.tech.total}</td><td>{r.demo ? <Badge tone="amber">{t('p7.demo')}</Badge> : <Link to={`/interview/report/${r.id}`}>{t('res.view')}</Link>}</td></tr>
          ))}</tbody>
        </table></div>
      )}

      <h2 style={{ fontSize: 'var(--step-2)' }}>{t('dash.recent')}</h2>
      {results.length === 0 ? (
        <EmptyState title={t('dash.empty.h')} text={t('dash.empty.p')} action={<Button to="/practice/setup">{t('dash.start')}</Button>} />
      ) : (
        <div className="scroll-x">
          <table className="table">
            <thead><tr><th>{t('res.date')}</th><th>{t('res.mode')}</th><th>{t('res.score')}</th><th>{t('res.acc')}</th><th /></tr></thead>
            <tbody>
              {results.slice(0, 8).map((r) => (
                <tr key={r.id}>
                  <td>{new Date(r.finishedAt).toLocaleDateString()}</td>
                  <td>{t(`mode.${r.mode}`)}{r.retry ? ` (${t('mode.retry')})` : ''}</td>
                  <td>{r.score}/{r.total}</td>
                  <td>{Math.round((r.correct / r.total) * 100)}%</td>
                  <td>{r.demo ? <Badge tone="amber">{t('p7.demo')}</Badge> : <Link to={`/practice/result/${r.id}`}>{t('res.view')}</Link>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      </div>
      <aside className="stack">
      <div className="panel">
        <h3>{t('dash.unlock.h')}</h3>
        <p className="muted">{t('dash.unlock.p')}</p>
        <div className="stack">
          <div><div className="row between"><span>{t('dash.unlock.mcq')}</span><b>{Math.min(real.length, api.UNLOCK_MCQ)}/{api.UNLOCK_MCQ}</b></div><ProgressBar value={Math.min(real.length, api.UNLOCK_MCQ)} max={api.UNLOCK_MCQ} label={t('dash.unlock.mcq')} /></div>
          <div><div className="row between"><span>{t('dash.unlock.int')}</span><b>{Math.min(interviews.length, api.UNLOCK_INTERVIEW)}/{api.UNLOCK_INTERVIEW}</b></div><ProgressBar value={Math.min(interviews.length, api.UNLOCK_INTERVIEW)} max={api.UNLOCK_INTERVIEW} label={t('dash.unlock.int')} /></div>
        </div>
      </div>

      <RewardCard />

      {user.org && <Badge>{t('dash.org', { org: user.org.name })}</Badge>}
      {pool && <p className="muted" style={{ margin: 0 }}>{t('p6.pool.left', { m: pool.mcq, i: pool.interview, d: new Date(pool.expiresAt).toLocaleDateString() })}</p>}
      {user.prep.readiness && user.prep.readiness.level !== 'skipped' && <p style={{ margin: 0 }}><Badge tone={{ ready: '', needs: 'amber', not: 'red' }[user.prep.readiness.level]}>{t(`p3.rd.level.${user.prep.readiness.level}`)}</Badge> <span className="muted">{t('p3.dash.readiness')}</span></p>}
      <div className="panel row between"><div><strong>{t('p4.dash.analytics')}</strong><div className="muted">{t('p4.dash.analytics.p')}</div></div><Button to="/analytics" variant="secondary" size="small">{t('p4.nav.analytics')}</Button></div>

      </aside>
      </div>
    </div>
  );
}
