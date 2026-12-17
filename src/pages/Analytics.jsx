import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import * as p4 from '../api/part4';
import { BarList, LineChart } from '../components/charts';
import { Badge, Button, Loading, ProgressBar } from '../components/ui';
import { useToast } from '../components/Toast';
import { findDesignation, findEmployer } from '../data/catalog';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';
import { isStudent } from '../api/viva';

const dayLabel = (ts) => new Date(ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

/** Full personal analytics (FR-8.1 to FR-8.7). Locked until 5 MCQ sessions + 5 interviews, with a limited preview before that. */
export default function Analytics() {
  const { t, tr } = useI18n();
  const { user } = useAuth();
  const toast = useToast();
  const [a, setA] = useState(null);
  const load = useCallback(() => p4.getAnalytics(user).then(setA), [user]);
  useEffect(() => { load(); }, [load]);
  if (!a) return <Loading />;

  const emp = findEmployer(user.prep.employer); const des = findDesignation(user.prep.employer, user.prep.designation);
  const need = p4.ANALYTICS_MIN;
  // Fake demo history is only offered when VITE_SHOW_DEMO_TOOLS=true, or when the account already holds demo data (so it can be cleared).
  const showDemo = import.meta.env.VITE_SHOW_DEMO_TOOLS === 'true' || a.hasDemo;
  const demoTools = !showDemo ? null : (
    <div className="panel rule row between">
      <div><strong>{t('p4.an.demo')}</strong><p className="muted" style={{ margin: 0 }}>{t('p4.an.demo.p')}</p></div>
      <div className="row">
        <Button size="small" variant="secondary" onClick={async () => { await p4.seedAnalyticsDemo(user); await load(); toast(t('p4.an.demo.done')); }}>{t('p4.an.demo.load')}</Button>
        {a.hasDemo && <Button size="small" variant="ghost" onClick={async () => { await p4.clearAnalyticsDemo(user); await load(); }}>{t('p4.an.demo.clear')}</Button>}
      </div>
    </div>
  );

  if (!a.unlocked) return (
    <div className="page container stack">
      <h1 style={{ fontSize: 'var(--step-3)', margin: 0 }}>{t('p4.an.h')}</h1>
      <div className="panel lift">
        <Badge tone="amber">{t('p4.an.locked')}</Badge>
        <p style={{ marginTop: '.6rem' }}>{t('p4.an.locked.p')}</p>
        <div className="grid two">
          {[['mcq', need.mcq, 'dash.unlock.mcq'], ['interview', need.interview, 'dash.unlock.int']].map(([k, n, label]) => (
            <div key={k}><div className="row between"><span>{t(label)}</span><b>{Math.min(a.counts[k], n)}/{n}</b></div><ProgressBar value={Math.min(a.counts[k], n)} max={n} label={t(label)} /></div>
          ))}
        </div>
      </div>
      <div className="panel">
        <h3>{t('p4.an.preview')}</h3>
        {a.trend.length ? <LineChart series={[{ name: t('p4.an.mcqtrend'), points: a.trend.map((p) => ({ label: dayLabel(p.at), y: p.pct })) }]} label={t('p4.an.mcqtrend')} /> : <p className="muted">{t('p4.an.preview.empty')}</p>}
        <h3>{t('p4.an.inttrend')}</h3>
        {a.interviewTrend.length >= 2
          ? <LineChart series={[{ name: t('p4.an.inttrend'), color: '#d93a2f', points: a.interviewTrend.map((p) => ({ label: dayLabel(p.at), y: p.pct })) }]} label={t('p4.an.inttrend')} />
          : <p className="muted">{t('p4.an.need2')}</p>}
        <div className="row"><Button to="/practice/setup">{t('dash.start')}</Button><Button to="/interview/setup" variant="secondary">{t('p3.dash.interview')}</Button></div>
      </div>
      {demoTools}
    </div>
  );

  const strong = a.topics.filter((x) => x.pct >= 70); const weak = [...a.topics].filter((x) => x.pct < 60).sort((x, y) => x.pct - y.pct);
  const skills = Object.entries(a.skills).filter(([, v]) => v != null).map(([k, v]) => ({ label: t(`p4.an.sk.${k}`), value: v }));
  const rdTone = a.readiness >= 70 ? '' : a.readiness >= 50 ? 'amber' : 'red';

  return (
    <div className="page container stack">
      <div className="row between">
        <div><h1 style={{ fontSize: 'var(--step-3)', margin: 0 }}>{t('p4.an.h')}</h1>{!isStudent(user) && <p className="muted" style={{ margin: 0 }}>{tr(emp)} · {tr(des)}</p>}</div>
        <Button variant="secondary" onClick={() => window.print()}>{t('p4.an.print')}</Button>
      </div>

      <div className="grid three">
        <div className="stat"><b>{a.readiness}%</b>{t('p4.an.readiness')} <Badge tone={rdTone}>{t(`p4.an.rd.${a.readiness >= 70 ? 'hi' : a.readiness >= 50 ? 'mid' : 'lo'}`)}</Badge></div>
        <div className="stat"><b>{a.mcqAvg}%</b>{t('p4.an.mcqavg')}</div>
        <div className="stat"><b>{a.intAvg ?? '-'}</b>{t('p4.an.intavg')}</div>
        <div className="stat"><b>{a.avgSecPerQ ?? '-'}s</b>{t('p4.an.avgtime')}</div>
        <div className="stat"><b>{a.streak}</b>{t('p4.an.streak')}</div>
        <div className="stat"><b>{a.coins}</b>{t('p4.an.coins')}</div>
      </div>

      <div className="grid two">
        <div className="panel"><h3>{t('p4.an.mcqtrend')}</h3><LineChart series={[{ name: t('p4.an.mcqtrend'), points: a.trend.map((p) => ({ label: dayLabel(p.at), y: p.pct })) }]} label={t('p4.an.mcqtrend')} /></div>
        <div className="panel"><h3>{t('p4.an.inttrend')}</h3><LineChart series={[{ name: t('p4.an.inttrend'), color: '#d93a2f', points: a.interviewTrend.map((p) => ({ label: dayLabel(p.at), y: p.pct })) }]} label={t('p4.an.inttrend')} /></div>
      </div>

      {a.cameraTrend?.length > 0 && (
        <div className="panel"><h3>{t('p18.an.title')}</h3>
          <LineChart series={[
            { name: t('p18.an.posture'), points: a.cameraTrend.map((p) => ({ label: dayLabel(p.at), y: p.posture })) },
            { name: t('p18.an.eye'), color: '#d93a2f', points: a.cameraTrend.map((p) => ({ label: dayLabel(p.at), y: p.eye })) },
          ]} label={t('p18.an.title')} />
        </div>
      )}

      <div className="grid two">
        <div className="panel"><h3>{t('p4.an.topics')}</h3><BarList rows={a.topics.map((x) => ({ label: x.subject, value: x.pct, sub: t('p4.an.qs', { n: x.n }) }))} /></div>
        <div className="stack">
          <div className="panel"><h3>{t('p4.an.diff')}</h3><BarList rows={a.difficulty.map((d) => ({ label: t(`p4.an.d.${d.level}`), value: d.pct, sub: t('p4.an.qs', { n: d.n }) }))} /></div>
          <div className="panel"><h3>{t('p4.an.sw')}</h3>
            <p style={{ margin: '0 0 .4rem' }}><b>{t('p4.an.strong')}:</b> {strong.length ? strong.map((x) => x.subject).join(', ') : '-'}</p>
            <p style={{ margin: 0 }}><b>{t('p4.an.weak')}:</b> {weak.length ? weak.map((x) => x.subject).join(', ') : '-'}</p>
          </div>
        </div>
      </div>

      {a.byType.length > 1 && (
        <div className="panel"><h3>{t('p17.an.type')}</h3><p className="muted" style={{ marginTop: 0 }}>{t('p17.an.type.p')}</p>
          <BarList rows={a.byType.map((x) => ({ label: t(`p13.type.${x.type}`), value: x.pct, sub: t('p4.an.qs', { n: x.n }) }))} /></div>
      )}

      <div className="panel"><h3>{t('p4.an.skills')}</h3><BarList rows={skills} /></div>

      <div className="panel lift stack">
        <h3 style={{ margin: 0 }}>{t('p4.an.plan')}</h3>
        {weak.length === 0 ? <p>{t('p4.an.plan.good')}</p> : (
          <ol>{weak.slice(0, 3).map((x, i) => <li key={x.subject}>{t(`p4.an.plan.${i}`, { s: x.subject, p: x.pct })} <Link to={`/practice/setup?subject=${encodeURIComponent(x.subject)}`}>{t('p4.an.plan.go')}</Link></li>)}</ol>
        )}
        {a.mistakes > 0 && <p style={{ margin: 0 }}>{t('p4.an.plan.mistakes', { n: a.mistakes })} <Link to="/practice/mistakes">{t('nav.mistakes')}</Link></p>}
        {a.skills.posture != null && a.skills.posture < 75 && <p style={{ margin: 0 }}>{t('p4.an.plan.posture')}</p>}
        {a.skills.confidence != null && a.skills.confidence < 75 && <p style={{ margin: 0 }}>{t('p4.an.plan.pace')}</p>}
      </div>
      {a.hasDemo && demoTools}
    </div>
  );
}
