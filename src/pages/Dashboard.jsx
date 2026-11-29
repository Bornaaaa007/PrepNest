import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import * as api from '../api';
import { Badge, Button, EmptyState, Loading, ProgressBar } from '../components/ui';
import { findDesignation, findEmployer } from '../data/catalog';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';

export default function Dashboard() {
  const { t, tr } = useI18n();
  const { user } = useAuth();
  const [results, setResults] = useState(null);
  const [mistakes, setMistakes] = useState(0);
  const [active, setActive] = useState(null);
  useEffect(() => {
    api.listResults(user.id).then(setResults);
    api.getMistakes(user.id).then((m) => setMistakes(m.length));
    api.findActiveSession(user.id).then(setActive);
  }, [user.id]);
  if (!results) return <Loading />;

  const real = results.filter((r) => !r.retry);
  const emp = findEmployer(user.prep.employer);
  const des = findDesignation(user.prep.employer, user.prep.designation);
  const out = user.quota.mcq <= 0;

  return (
    <div className="page container stack">
      <div className="row between">
        <div>
          <h1 style={{ fontSize: 'var(--step-3)', marginBottom: '.2rem' }}>{t('dash.hi', { name: user.name.split(' ')[0] })}</h1>
          <p className="muted" style={{ margin: 0 }}>{t('dash.target')}: <strong>{tr(emp)} · {tr(des)}</strong> <Link to="/onboarding">{t('dash.change')}</Link></p>
        </div>
        <Button to="/practice/setup" disabled={out}>{t('dash.start')}</Button>
      </div>

      {active && (
        <div className="panel rule row between">
          <strong>{t('dash.resume')}</strong>
          <Button to={`/practice/session/${active.id}`} size="small">{t('dash.resume.cta')}</Button>
        </div>
      )}

      {user.org && <Badge>{t('dash.org', { org: user.org.name })}</Badge>}

      <div className="grid three">
        <div className={`stat ${out ? 'warn' : ''}`}><b>{user.quota.mcq}</b>{t('dash.q.mcq')}</div>
        <div className="stat"><b>{user.quota.interview}</b>{t('dash.q.interview')}</div>
        <div className="stat"><b>{mistakes}</b><Link to="/practice/mistakes">{t('dash.mistakes')}</Link></div>
      </div>
      {out && <div className="panel rule"><strong>{t('dash.out')}</strong> <Link to="/pricing">{t('nav.pricing')}</Link></div>}

      <div className="panel">
        <h3>{t('dash.unlock.h')}</h3>
        <p className="muted">{t('dash.unlock.p')}</p>
        <div className="grid two">
          <div><div className="row between"><span>{t('dash.unlock.mcq')}</span><b>{Math.min(real.length, api.UNLOCK_MCQ)}/{api.UNLOCK_MCQ}</b></div><ProgressBar value={Math.min(real.length, api.UNLOCK_MCQ)} max={api.UNLOCK_MCQ} label={t('dash.unlock.mcq')} /></div>
          <div><div className="row between"><span>{t('dash.unlock.int')}</span><b>0/{api.UNLOCK_INTERVIEW}</b></div><ProgressBar value={0} max={api.UNLOCK_INTERVIEW} label={t('dash.unlock.int')} /></div>
        </div>
      </div>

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
                  <td><Link to={`/practice/result/${r.id}`}>{t('res.view')}</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
