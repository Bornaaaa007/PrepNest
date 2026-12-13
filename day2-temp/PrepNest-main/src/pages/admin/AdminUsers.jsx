import { useCallback, useEffect, useMemo, useState } from 'react';
import * as adm from '../../api/admin';
import { Badge, Button, EmptyState, Field, Loading, Modal } from '../../components/ui';
import { useToast } from '../../components/Toast';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../i18n';

export default function AdminUsers() {
  const { t } = useI18n();
  const { user: actor } = useAuth();
  const toast = useToast();
  const [rows, setRows] = useState(null);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('all');
  const [quota, setQuota] = useState(null);
  const load = useCallback(() => adm.listUsers().then(setRows), []);
  useEffect(() => { load(); }, [load]);

  const shown = useMemo(() => (rows || []).filter((u) => {
    const hit = !q || `${u.name} ${u.contact}`.toLowerCase().includes(q.toLowerCase());
    return hit && (status === 'all' || (status === 'suspended') === u.suspended);
  }), [rows, q, status]);
  if (!rows) return <Loading />;

  const toggle = async (u) => {
    await adm.setUserSuspended(actor, u.id, !u.suspended);
    toast(t(u.suspended ? 'p5.users.reactivated' : 'p5.users.suspended')); load();
  };
  return (
    <>
      <h1>{t('p5.users.h')}</h1>
      <div className="toolbar">
        <Field className="grow" label={t('p5.search')} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('p5.users.search.ph')} />
        <Field as="select" label={t('p5.status')} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">{t('p5.all')}</option><option value="active">{t('p5.st.active')}</option><option value="suspended">{t('p5.st.suspended')}</option>
        </Field>
      </div>
      {!shown.length ? <EmptyState title={t('p5.none')} /> : (
        <div className="scroll-x">
          <table className="table">
            <thead><tr><th>{t('p5.users.name')}</th><th>{t('p5.users.track')}</th><th>{t('p5.users.org')}</th><th>{t('p5.users.sessions')}</th><th>{t('p5.users.quota')}</th><th>{t('p5.users.joined')}</th><th>{t('p5.status')}</th><th /></tr></thead>
            <tbody>{shown.map((u) => (
              <tr key={u.id}>
                <td>{u.name} {u.demo && <Badge tone="amber">{t('p7.demo')}</Badge>}<br /><small className="muted">{u.contact}</small></td>
                <td>{u.track.toUpperCase()}</td><td>{u.org || '-'}</td><td>{u.sessions}</td>
                <td>{u.quota.mcq} / {u.quota.interview}</td><td>{new Date(u.createdAt).toLocaleDateString()}</td>
                <td><Badge tone={u.suspended ? 'red' : ''}>{t(u.suspended ? 'p5.st.suspended' : 'p5.st.active')}</Badge></td>
                <td className="row"><Button size="small" variant="secondary" onClick={() => setQuota({ u, mcq: u.quota.mcq, interview: u.quota.interview, reason: '' })}>{t('p5.users.adjust')}</Button>
                  <Button size="small" variant={u.suspended ? 'secondary' : 'ghost'} onClick={() => toggle(u)}>{t(u.suspended ? 'p5.reactivate' : 'p5.suspend')}</Button></td>
              </tr>))}
            </tbody>
          </table>
        </div>
      )}
      {quota && (
        <Modal title={t('p5.users.adjust.h', { name: quota.u.name })} onClose={() => setQuota(null)}
          actions={<><Button variant="secondary" onClick={() => setQuota(null)}>{t('p4.cancel')}</Button>
            <Button onClick={async () => { await adm.adjustQuota(actor, quota.u.id, { mcq: Number(quota.mcq), interview: Number(quota.interview) }, quota.reason); toast(t('p5.saved')); setQuota(null); load(); }}>{t('p5.save')}</Button></>}>
          <Field type="number" min="0" label={t('p5.users.mcq')} value={quota.mcq} onChange={(e) => setQuota({ ...quota, mcq: Math.max(0, e.target.value) })} />
          <Field type="number" min="0" label={t('p5.users.interview')} value={quota.interview} onChange={(e) => setQuota({ ...quota, interview: Math.max(0, e.target.value) })} />
          <Field label={t('p5.reason')} hint={t('p5.reason.hint')} value={quota.reason} onChange={(e) => setQuota({ ...quota, reason: e.target.value })} />
        </Modal>
      )}
    </>
  );
}
