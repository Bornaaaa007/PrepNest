import { useCallback, useEffect, useState } from 'react';
import * as adm from '../../api/admin';
import { Badge, Button, EmptyState, Field, Loading, Modal } from '../../components/ui';
import { useToast } from '../../components/Toast';
import { useAuth } from '../../context/AuthContext';
import { OrgLogo } from '../../components/OrgLogo';
import { useI18n } from '../../i18n';

const TONE = { approved: '', pending: 'amber', suspended: 'red', rejected: 'red' };

export default function AdminOrgs() {
  const { t } = useI18n();
  const { user: actor } = useAuth();
  const toast = useToast();
  const [rows, setRows] = useState(null);
  const [filter, setFilter] = useState('all');
  const [view, setView] = useState(null);
  const [confirm, setConfirm] = useState(null); // { org, status, reason }
  const load = useCallback(() => adm.listOrgs().then(setRows), []);
  useEffect(() => { load(); }, [load]);
  if (!rows) return <Loading />;
  const shown = rows.filter((o) => filter === 'all' || o.status === filter);
  const act = (org, status) => (status === 'approved' ? run(org, status, '') : setConfirm({ org, status, reason: '' }));
  const run = async (org, status, reason) => { await adm.setOrgStatus(actor, org.id, status, reason); toast(t('p5.org.updated')); setConfirm(null); setView(null); load(); };
  const actions = (o) => ({
    pending: ['approved', 'rejected'], approved: ['suspended'], suspended: ['approved'], rejected: ['approved'],
  }[o.status] || []);
  return (
    <>
      <h1>{t('p5.org.h')}</h1>
      <div className="toolbar">
        <Field as="select" label={t('p5.status')} value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="all">{t('p5.all')}</option>
          {Object.keys(TONE).map((k) => <option key={k} value={k}>{t(`p5.org.st.${k}`)}</option>)}
        </Field>
      </div>
      {!shown.length ? <EmptyState title={t('p5.none')} /> : (
        <div className="scroll-x">
          <table className="table">
            <thead><tr><th>{t('p5.org.name')}</th><th>{t('p5.org.contact')}</th><th>{t('p5.org.students')}</th><th>{t('p5.org.license')}</th><th>{t('p5.status')}</th><th /></tr></thead>
            <tbody>{shown.map((o) => (
              <tr key={o.id}>
                <td><OrgLogo src={o.logo} size={32} /> {o.name} {o.demo && <Badge tone="amber">{t('p7.demo')}</Badge>}<br /><small className="muted">{new Date(o.createdAt).toLocaleDateString()}</small></td>
                <td>{o.contactPerson}<br /><small className="muted">{o.email}</small></td>
                <td>{o.students}</td><td>{o.license || <span className="muted">{t('p5.org.nolicense')}</span>}</td>
                <td><Badge tone={TONE[o.status]}>{t(`p5.org.st.${o.status}`)}</Badge></td>
                <td className="row"><Button size="small" variant="ghost" onClick={() => setView(o)}>{t('p5.view')}</Button>
                  {actions(o).map((s) => <Button key={s} size="small" variant={s === 'approved' ? 'primary' : 'secondary'} onClick={() => act(o, s)}>{t(`p5.org.do.${s}`)}</Button>)}</td>
              </tr>))}
            </tbody>
          </table>
        </div>
      )}
      {view && (
        <Modal title={view.name} onClose={() => setView(null)} actions={<Button variant="secondary" onClick={() => setView(null)}>{t('p4.close')}</Button>}>
          <dl className="stack">
            <OrgLogo src={view.logo} />
            <p><b>{t('p5.org.contact')}:</b> {view.contactPerson}, {view.email}, {view.phone}</p>
            <p><b>{t('p5.org.address')}:</b> {view.address || '-'}</p>
            <p><b>{t('p5.org.license')}:</b> {view.license || t('p5.org.nolicense')}</p>
            <p><b>{t('p5.org.students')}:</b> {view.students}</p>
            <p><b>{t('p5.status')}:</b> <Badge tone={TONE[view.status]}>{t(`p5.org.st.${view.status}`)}</Badge></p>
          </dl>
        </Modal>
      )}
      {confirm && (
        <Modal title={t(`p5.org.do.${confirm.status}`) + ': ' + confirm.org.name} onClose={() => setConfirm(null)}
          actions={<><Button variant="secondary" onClick={() => setConfirm(null)}>{t('p4.cancel')}</Button>
            <Button disabled={!confirm.reason.trim()} onClick={() => run(confirm.org, confirm.status, confirm.reason)}>{t('p4.confirm')}</Button></>}>
          <Field as="textarea" rows="3" label={t('p5.reason')} hint={t('p5.reason.req')} value={confirm.reason} onChange={(e) => setConfirm({ ...confirm, reason: e.target.value })} />
        </Modal>
      )}
    </>
  );
}
