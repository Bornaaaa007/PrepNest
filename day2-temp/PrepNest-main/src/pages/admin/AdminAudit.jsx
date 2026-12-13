import { useEffect, useMemo, useState } from 'react';
import * as adm from '../../api/admin';
import { EmptyState, Field, Loading, Button } from '../../components/ui';
import { useI18n } from '../../i18n';

const PAGE = 50;

export default function AdminAudit() {
  const { t } = useI18n();
  const [rows, setRows] = useState(null);
  const [q, setQ] = useState('');
  const [actor, setActor] = useState('all');
  const [limit, setLimit] = useState(PAGE);
  useEffect(() => { adm.listAudit().then(setRows); }, []);
  const actors = useMemo(() => [...new Set((rows || []).map((r) => r.actor))], [rows]);
  if (!rows) return <Loading />;
  const shown = rows.filter((r) => (actor === 'all' || r.actor === actor) && (!q || `${r.action} ${r.target} ${r.detail}`.toLowerCase().includes(q.toLowerCase())));
  const csv = () => {
    const data = [['time', 'actor', 'role', 'action', 'target', 'detail'], ...shown.map((r) => [new Date(r.at).toISOString(), r.actor, r.role, r.action, r.target, r.detail])];
    const url = URL.createObjectURL(new Blob(['\ufeff' + data.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' }));
    Object.assign(document.createElement('a'), { href: url, download: 'audit-log.csv' }).click(); URL.revokeObjectURL(url);
  };
  return (
    <>
      <div className="row between"><h1>{t('p5.audit.h')}</h1><Button variant="secondary" onClick={csv}>{t('p5.q.export')}</Button></div>
      <div className="toolbar">
        <Field className="grow" label={t('p5.search')} value={q} onChange={(e) => { setQ(e.target.value); setLimit(PAGE); }} placeholder={t('p5.audit.search.ph')} />
        <Field as="select" label={t('p5.actor')} value={actor} onChange={(e) => setActor(e.target.value)}><option value="all">{t('p5.all')}</option>{actors.map((a) => <option key={a}>{a}</option>)}</Field>
      </div>
      {!shown.length ? <EmptyState title={t('p5.none')} /> : (
        <div className="scroll-x"><table className="table">
          <thead><tr><th>{t('p5.when')}</th><th>{t('p5.actor')}</th><th>{t('p5.action')}</th><th>{t('p5.target')}</th><th>{t('p5.audit.detail')}</th></tr></thead>
          <tbody>{shown.slice(0, limit).map((r) => <tr key={r.id}><td>{new Date(r.at).toLocaleString()}</td><td>{r.actor}<br /><small className="muted">{r.role}</small></td><td><code>{r.action}</code></td><td>{r.target}</td><td>{r.detail}</td></tr>)}</tbody></table></div>
      )}
      <div className="row between"><span className="muted">{t('p5.showing', { a: Math.min(limit, shown.length), b: shown.length })}</span>{shown.length > limit && <Button size="small" variant="secondary" onClick={() => setLimit(limit + PAGE)}>{t('p5.more')}</Button>}</div>
    </>
  );
}
