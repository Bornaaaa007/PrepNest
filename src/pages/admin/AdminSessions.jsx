import { useCallback, useEffect, useState } from 'react';
import * as a3 from '../../api/admin3';
import { Badge, Button, EmptyState, Field, Loading, Modal } from '../../components/ui';
import { useToast } from '../../components/Toast';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../i18n';
import { downloadCsv } from '../../utils/csv';

export default function AdminSessions() {
  const { t } = useI18n();
  const { user: actor } = useAuth();
  const toast = useToast();
  const [rows, setRows] = useState(null);
  const [q, setQ] = useState('');
  const [type, setType] = useState('all');
  const [status, setStatus] = useState('all');
  const [confirm, setConfirm] = useState(null); // { row, reason }
  const load = useCallback(() => a3.listSessions().then(setRows), []);
  useEffect(() => { load(); }, [load]);
  if (!rows) return <Loading />;
  const stateOf = (r) => (r.refunded ? 'refunded' : r.status);
  const shown = rows.filter((r) => (type === 'all' || r.type === type) && (status === 'all' || stateOf(r) === status)
    && r.userName.toLowerCase().includes(q.trim().toLowerCase()));
  const run = async () => {
    try { await a3.refundSession(actor, confirm.row, confirm.reason); toast(t('p6.ses.done')); } catch (e) { toast(e.message, 'error'); }
    setConfirm(null); load();
  };
  return (
    <>
      <h1>{t('p6.ses.h')}</h1>
      <div className="grid three">
        <div className="stat"><b>{rows.length}</b>{t('p6.ses.total')}</div>
        <div className="stat"><b>{rows.filter((r) => stateOf(r) === 'active').length}</b>{t('p6.st.active')}</div>
        <div className="stat"><b>{rows.filter((r) => r.refunded).length}</b>{t('p6.st.refunded')}</div>
      </div>
      <div className="toolbar">
        <Field label={t('p6.search')} value={q} onChange={(e) => setQ(e.target.value)} />
        <Field as="select" label={t('p6.ses.type')} value={type} onChange={(e) => setType(e.target.value)}>
          {['all', 'mcq', 'interview'].map((k) => <option key={k} value={k}>{t(`p6.type.${k}`)}</option>)}
        </Field>
        <Field as="select" label={t('p5.status')} value={status} onChange={(e) => setStatus(e.target.value)}>
          {['all', 'active', 'done', 'refunded'].map((k) => <option key={k} value={k}>{t(`p6.st.${k}`)}</option>)}
        </Field>
        <Button variant="secondary" disabled={!shown.length} onClick={() => downloadCsv([['Session', 'User', 'Type', 'Status', 'Score', 'Paid by', 'Date'], ...shown.map((r) => [r.id, r.userName, r.type, stateOf(r), r.score ?? '', r.funding || 'personal', new Date(r.at).toISOString()])], 'sessions.csv')}>{t('p6.csv')}</Button>
      </div>
      {!shown.length ? <EmptyState title={t('p5.none')} /> : (
        <div className="scroll-x"><table className="table">
          <thead><tr><th>{t('res.date')}</th><th>{t('auth.name')}</th><th>{t('p6.ses.type')}</th><th>{t('res.score')}</th><th>{t('p6.ses.paid')}</th><th>{t('p5.status')}</th><th /></tr></thead>
          <tbody>{shown.slice(0, 100).map((r) => (
            <tr key={r.id}>
              <td>{new Date(r.at).toLocaleString()}</td><td>{r.userName} {r.demo && <Badge tone="amber">{t('p7.demo')}</Badge>}</td>
              <td>{t(`p6.type.${r.type}`)}{r.retry ? ` (${t('mode.retry')})` : ''}</td><td>{r.score ?? '-'}</td>
              <td>{t(`p6.fund.${r.funding || 'personal'}`)}</td>
              <td><Badge tone={r.refunded ? 'red' : r.status === 'active' ? 'amber' : ''}>{t(`p6.st.${stateOf(r)}`)}</Badge>{r.refunded && <><br /><small className="muted">{r.refunded.reason}</small></>}</td>
              <td>{!r.refunded && !r.retry && r.status !== 'void' && <Button size="small" variant="secondary" onClick={() => setConfirm({ row: r, reason: '' })}>{t('p6.ses.refund')}</Button>}</td>
            </tr>))}
          </tbody>
        </table></div>
      )}
      {confirm && (
        <Modal title={`${t('p6.ses.refund')}: ${confirm.row.userName}`} onClose={() => setConfirm(null)}
          actions={<><Button variant="secondary" onClick={() => setConfirm(null)}>{t('p4.cancel')}</Button><Button disabled={!confirm.reason.trim()} onClick={run}>{t('p4.confirm')}</Button></>}>
          <p>{t(confirm.row.status === 'active' ? 'p6.ses.refund.active' : 'p6.ses.refund.p')}</p>
          <Field as="textarea" rows="3" label={t('p5.reason')} hint={t('p5.reason.req')} value={confirm.reason} onChange={(e) => setConfirm({ ...confirm, reason: e.target.value })} />
        </Modal>
      )}
    </>
  );
}
