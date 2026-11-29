import { useCallback, useEffect, useState } from 'react';
import * as a3 from '../../api/admin3';
import { Badge, Button, EmptyState, Field, Loading, Modal } from '../../components/ui';
import { useToast } from '../../components/Toast';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../i18n';
import { downloadCsv } from '../../utils/csv';

const TONE = { active: '', inactive: 'red', expired: 'red', full: 'amber' };
const day = (x) => (x ? new Date(x).toLocaleDateString() : '-');

export default function AdminCodes() {
  const { t } = useI18n();
  const { user: actor } = useAuth();
  const toast = useToast();
  const [rows, setRows] = useState(null);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('all');
  const [view, setView] = useState(null);
  const [confirm, setConfirm] = useState(null); // { row, reason }
  const load = useCallback(() => a3.listAllCodes().then(setRows), []);
  useEffect(() => { load(); }, [load]);
  if (!rows) return <Loading />;
  const shown = rows.filter((c) => (status === 'all' || (status === 'flagged' ? c.suspicious : c.status === status))
    && `${c.code} ${c.orgName}`.toLowerCase().includes(q.trim().toLowerCase()));
  const run = async () => {
    await a3.adminSetCode(actor, confirm.row, !confirm.row.active, confirm.reason);
    setConfirm(null); toast(t('p5.saved')); load();
  };
  return (
    <>
      <h1>{t('p6.codes.h')}</h1>
      <div className="toolbar">
        <Field label={t('p6.search')} value={q} onChange={(e) => setQ(e.target.value)} />
        <Field as="select" label={t('p5.status')} value={status} onChange={(e) => setStatus(e.target.value)}>
          {['all', ...Object.keys(TONE), 'flagged'].map((k) => <option key={k} value={k}>{t(`p6.st.${k}`)}</option>)}
        </Field>
        <Button variant="secondary" disabled={!shown.length} onClick={() => downloadCsv([['Code', 'Organization', 'Used', 'Limit', 'Expires', 'Status'], ...shown.map((c) => [c.code, c.orgName, c.used, c.limit || '', day(c.expiresAt), c.status])], 'referral-codes.csv')}>{t('p6.csv')}</Button>
      </div>
      {!shown.length ? <EmptyState title={t('p5.none')} /> : (
        <div className="scroll-x"><table className="table">
          <thead><tr><th>{t('p6.codes.code')}</th><th>{t('p5.org.name')}</th><th>{t('p6.codes.used')}</th><th>{t('p6.codes.expiry')}</th><th>{t('p5.status')}</th><th /></tr></thead>
          <tbody>{shown.map((c) => (
            <tr key={c.code}>
              <td><strong>{c.code}</strong> {c.demo && <Badge tone="amber">{t('p7.demo')}</Badge>}</td><td>{c.orgName}</td>
              <td>{c.used}/{c.limit || '∞'}</td><td>{day(c.expiresAt)}</td>
              <td><Badge tone={TONE[c.status]}>{t(`p6.st.${c.status}`)}</Badge> {c.suspicious && <Badge tone="amber">{t('p6.st.flagged')}</Badge>}</td>
              <td className="row"><Button size="small" variant="ghost" onClick={() => setView(c)}>{t('p5.view')}</Button>
                <Button size="small" variant="secondary" onClick={() => setConfirm({ row: c, reason: '' })}>{t(c.active ? 'p2.deactivate' : 'p2.activate')}</Button></td>
            </tr>))}
          </tbody>
        </table></div>
      )}
      {view && (
        <Modal title={view.code} onClose={() => setView(null)} actions={<Button variant="secondary" onClick={() => setView(null)}>{t('p4.close')}</Button>}>
          <p>{view.orgName} · {t('p6.codes.created', { d: day(view.createdAt) })}</p>
          {view.joined.length ? <ul>{view.joined.map((j) => <li key={`${j.name}${j.at}`}>{j.name} · {new Date(j.at).toLocaleString()}</li>)}</ul> : <p className="muted">{t('p6.codes.nolog')}</p>}
        </Modal>
      )}
      {confirm && (
        <Modal title={`${t(confirm.row.active ? 'p2.deactivate' : 'p2.activate')}: ${confirm.row.code}`} onClose={() => setConfirm(null)}
          actions={<><Button variant="secondary" onClick={() => setConfirm(null)}>{t('p4.cancel')}</Button><Button disabled={!confirm.reason.trim()} onClick={run}>{t('p4.confirm')}</Button></>}>
          <Field as="textarea" rows="3" label={t('p5.reason')} hint={t('p5.reason.req')} value={confirm.reason} onChange={(e) => setConfirm({ ...confirm, reason: e.target.value })} />
        </Modal>
      )}
    </>
  );
}
