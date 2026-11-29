import { useCallback, useEffect, useMemo, useState } from 'react';
import * as p2 from '../api/part2';
import { getUser } from '../api';
import { Badge, Button, EmptyState, Field, Loading } from '../components/ui';
import { useToast } from '../components/Toast';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';

const dateOf = (ts) => (ts ? new Date(ts).toLocaleDateString() : '-');

function downloadCsv(rows, name) {
  const csv = rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
  const url = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' })); // BOM keeps Bangla names readable in Excel
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  URL.revokeObjectURL(url);
}

export default function OrgPortal() {
  const { t } = useI18n();
  const { user, setUser } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState('overview');
  const [codes, setCodes] = useState(null);
  const [students, setStudents] = useState(null);
  const [form, setForm] = useState({ limit: 50, expiry: '' });
  const [q, setQ] = useState('');
  const [sort, setSort] = useState('name');

  const load = useCallback(async () => {
    setCodes(await p2.getOrgCodes(user.id));
    setStudents(await p2.listStudents(user.id));
  }, [user.id]);
  useEffect(() => { load(); }, [load]);

  const list = useMemo(() => {
    const f = (students || []).filter((s) => s.name.toLowerCase().includes(q.toLowerCase()));
    const by = { name: (a, b) => a.name.localeCompare(b.name), sessions: (a, b) => b.sessions - a.sessions, accuracy: (a, b) => (b.accuracy ?? -1) - (a.accuracy ?? -1) };
    return [...f].sort(by[sort]);
  }, [students, q, sort]);

  if (user.status === 'pending') return (
    <div className="page narrow stack">
      <h1 style={{ fontSize: 'var(--step-3)' }}>{user.orgInfo.name}</h1>
      <div className="panel rule">
        <Badge tone="amber">{t('org.pending')}</Badge>
        <p style={{ marginTop: '.6rem' }}>{t('org.pending.p')}</p>
        <Button variant="secondary" size="small" onClick={async () => { await p2.approveOrg(user.id); setUser(await getUser(user.id)); }}>{t('p2.approve.demo')}</Button>
      </div>
    </div>
  );
  if (!codes || !students) return <Loading />;

  const create = async () => {
    const expiresAt = form.expiry ? new Date(form.expiry).getTime() + 86399999 : null;
    const c = await p2.createCode(user, { limit: Number(form.limit), expiresAt });
    toast(t('p2.code.created', { code: c.code })); load();
  };
  const totalSessions = students.reduce((a, s) => a + s.sessions, 0);

  return (
    <div className="page container stack">
      <div className="row between"><h1 style={{ fontSize: 'var(--step-3)', margin: 0 }}>{user.orgInfo.name}</h1><Badge>{t('p2.approved')}</Badge></div>
      <div className="row" role="tablist">
        {['overview', 'codes', 'students'].map((k) => <button key={k} role="tab" aria-selected={tab === k} className={`btn small ${tab === k ? '' : 'secondary'}`} onClick={() => setTab(k)}>{t(`p2.tab.${k}`)}</button>)}
      </div>

      {tab === 'overview' && (
        <div className="grid three">
          <div className="stat"><b>{students.length}</b>{t('p2.stat.students')}</div>
          <div className="stat"><b>{codes.filter((c) => c.active).length}</b>{t('p2.stat.codes')}</div>
          <div className="stat"><b>{totalSessions}</b>{t('p2.stat.sessions')}</div>
        </div>
      )}

      {tab === 'codes' && (
        <>
          <div className="panel">
            <h3>{t('p2.code.new')}</h3>
            <div className="grid two">
              <Field label={t('p2.code.limit')} type="number" min="1" value={form.limit} onChange={(e) => setForm({ ...form, limit: e.target.value })} />
              <Field label={t('p2.code.expiry')} type="date" value={form.expiry} onChange={(e) => setForm({ ...form, expiry: e.target.value })} />
            </div>
            <Button onClick={create}>{t('p2.code.create')}</Button>
          </div>
          {codes.length === 0 ? <EmptyState title={t('p2.code.empty')} /> : (
            <div className="scroll-x"><table className="table">
              <thead><tr><th>{t('auth.referral.short')}</th><th>{t('p2.code.used')}</th><th>{t('p2.code.expiry')}</th><th>{t('p2.status')}</th><th /></tr></thead>
              <tbody>{codes.map((c) => {
                const expired = c.expiresAt && c.expiresAt < Date.now();
                return (
                  <tr key={c.code}>
                    <td><strong>{c.code}</strong> <button className="btn ghost small" onClick={() => { navigator.clipboard?.writeText(c.code); toast(t('p2.copied')); }}>{t('p2.copy')}</button></td>
                    <td>{c.used}/{c.limit || '∞'}</td><td>{dateOf(c.expiresAt)}</td>
                    <td><Badge tone={c.active && !expired ? '' : 'red'}>{c.active && !expired ? t('p2.active') : expired ? t('p2.expired') : t('p2.inactive')}</Badge></td>
                    <td><Button size="small" variant="secondary" onClick={async () => { await p2.setCodeActive(c.code, !c.active); load(); }}>{c.active ? t('p2.deactivate') : t('p2.activate')}</Button></td>
                  </tr>
                );
              })}</tbody>
            </table></div>
          )}
        </>
      )}

      {tab === 'students' && (
        <>
          <div className="row between">
            <div className="row">
              <Field label={t('p2.search')} value={q} onChange={(e) => setQ(e.target.value)} />
              <Field label={t('p2.sort')} as="select" value={sort} onChange={(e) => setSort(e.target.value)}>
                {['name', 'sessions', 'accuracy'].map((k) => <option key={k} value={k}>{t(`p2.sort.${k}`)}</option>)}
              </Field>
            </div>
            <Button variant="secondary" disabled={!list.length} onClick={() => downloadCsv([['Name', 'Code', 'Sessions', 'Accuracy %', 'Last active'], ...list.map((s) => [s.name, s.code, s.sessions, s.accuracy ?? '', dateOf(s.lastAt)])], 'students.csv')}>{t('p2.export')}</Button>
          </div>
          {list.length === 0 ? <EmptyState title={t('p2.students.empty')} text={t('p2.students.empty.p')} /> : (
            <div className="scroll-x"><table className="table">
              <thead><tr><th>{t('auth.name')}</th><th>{t('p2.sort.sessions')}</th><th>{t('res.acc')}</th><th>{t('p2.last')}</th></tr></thead>
              <tbody>{list.map((s) => <tr key={s.id}><td>{s.name}</td><td>{s.sessions}</td><td>{s.accuracy == null ? '-' : `${s.accuracy}%`}</td><td>{dateOf(s.lastAt)}</td></tr>)}</tbody>
            </table></div>
          )}
        </>
      )}
    </div>
  );
}