import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import * as adm from '../../api/admin';
import { LineChart } from '../../components/charts';
import { Loading } from '../../components/ui';
import { useI18n } from '../../i18n';

export default function AdminOverview() {
  const { t } = useI18n();
  const [s, setS] = useState(null);
  useEffect(() => { adm.getAdminStats().then(setS); }, []);
  if (!s) return <Loading />;
  const stat = (n, label, warn) => <div className={`stat ${warn && n > 0 ? 'warn' : ''}`}><b>{n}</b>{label}</div>;
  return (
    <>
      <h1>{t('p5.ov.h')}</h1>
      <div className="grid three">
        {stat(s.users, t('p5.ov.users', { n: s.newWeek }))}
        {stat(s.orgs, t('p5.ov.orgs'))}
        {stat(s.approvedQ, t('p5.ov.approvedQ'))}
        {stat(s.pendingOrgs, t('p5.ov.pendingOrgs'), true)}
        {stat(s.pendingQ, t('p5.ov.pendingQ'), true)}
        {stat(s.openFlags, t('p5.ov.openFlags'), true)}
      </div>
      <div className="grid two">
        <section className="panel">
          <h2 style={{ fontSize: 'var(--step-1)' }}>{t('p5.ov.signups')}</h2>
          <LineChart label={t('p5.ov.signups')} yMax={Math.max(4, ...s.signups.map((d) => d.y))} series={[{ name: t('p5.ov.signups'), points: s.signups }]} />
        </section>
        <section className="panel stack">
          <h2 style={{ fontSize: 'var(--step-1)' }}>{t('p5.ov.queues')}</h2>
          <p><Link to="/admin/orgs">{t('p5.ov.q.orgs', { n: s.pendingOrgs })}</Link></p>
          <p><Link to="/admin/questions?status=pending">{t('p5.ov.q.questions', { n: s.pendingQ })}</Link></p>
          <p><Link to="/admin/flags">{t('p5.ov.q.flags', { n: s.openFlags })}</Link></p>
        </section>
      </div>
      <section className="panel">
        <h2 style={{ fontSize: 'var(--step-1)' }}>{t('p5.ov.recent')}</h2>
        <div className="scroll-x">
          <table className="table"><thead><tr><th>{t('p5.when')}</th><th>{t('p5.actor')}</th><th>{t('p5.action')}</th><th>{t('p5.target')}</th></tr></thead>
            <tbody>{s.audit.map((a) => <tr key={a.id}><td>{new Date(a.at).toLocaleString()}</td><td>{a.actor}</td><td><code>{a.action}</code></td><td>{a.target}</td></tr>)}</tbody>
          </table>
        </div>
      </section>
    </>
  );
}
