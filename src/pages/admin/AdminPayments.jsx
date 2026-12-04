import { useCallback, useEffect, useMemo, useState } from 'react';
import * as a2 from '../../api/admin2';
import { BarList, LineChart } from '../../components/charts';
import { Badge, Button, EmptyState, Field, Loading, Modal } from '../../components/ui';
import { useToast } from '../../components/Toast';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../i18n';

const TONE = { paid: '', pending: 'amber', failed: 'red', refund_requested: 'amber', refunded: 'red' };
const tk = (n) => `Tk ${Number(n || 0).toLocaleString()}`;
const TABS = ['payments', 'refunds', 'revenue', 'usage'];

export default function AdminPayments() {
  const { t } = useI18n();
  const { user: actor } = useAuth();
  const toast = useToast();
  const [orders, setOrders] = useState(null);
  const [usage, setUsage] = useState(null);
  const [tab, setTab] = useState('payments');
  const [f, setF] = useState({ q: '', status: 'all', method: 'all' });
  const [dec, setDec] = useState(null); // { order, approve, note }
  const load = useCallback(() => a2.listPayments().then(setOrders), []);
  useEffect(() => { load(); a2.usageReport().then(setUsage); }, [load]);
  const rep = useMemo(() => (orders ? a2.revenueReport(orders) : null), [orders]);
  if (!orders || !rep) return <Loading />;
  const shown = orders.filter((o) => (f.status === 'all' || o.status === f.status) && (f.method === 'all' || o.method === f.method) && (!f.q || `${o.userName} ${o.id}`.toLowerCase().includes(f.q.toLowerCase())));
  const refunds = orders.filter((o) => o.status === 'refund_requested');
  const stat = (n, label, warn) => <div className={`stat ${warn && n > 0 ? 'warn' : ''}`}><b>{n}</b>{label}</div>;
  const max = Math.max(1, ...rep.byMethod.map((x) => x[1]));
  const csv = () => {
    const rows = [['id', 'user', 'plan', 'method', 'amount', 'status', 'date'], ...shown.map((o) => [o.id, o.userName, o.planId, o.method, o.amount, o.status, new Date(o.at).toISOString()])];
    const url = URL.createObjectURL(new Blob(['\ufeff' + rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' }));
    Object.assign(document.createElement('a'), { href: url, download: 'payments.csv' }).click(); URL.revokeObjectURL(url);
  };
  const Table = ({ rows, withActions }) => (!rows.length ? <EmptyState title={t('p5.none')} /> : (
    <div className="scroll-x"><table className="table">
      <thead><tr><th>{t('p5.pay.order')}</th><th>{t('p5.pay.user')}</th><th>{t('p5.pay.plan')}</th><th>{t('p4.bill.method')}</th><th>{t('p4.bill.amount')}</th><th>{t('p5.status')}</th><th>{t('p5.when')}</th>{withActions && <th />}</tr></thead>
      <tbody>{rows.map((o) => (
        <tr key={o.id}><td><small>{o.id}</small> {o.demo && <Badge tone="amber">{t('p7.demo')}</Badge>}</td><td>{o.userName}</td><td>{o.planId}</td><td>{o.method}</td><td>{tk(o.amount)}</td>
          <td><Badge tone={TONE[o.status]}>{t(`p4.bill.s.${o.status}`)}</Badge></td><td>{new Date(o.at).toLocaleDateString()}</td>
          {withActions && <td className="row">
            {o.status === 'refund_requested' && <><Button size="small" onClick={() => setDec({ order: o, approve: true, note: '' })}>{t('p5.pay.approve')}</Button><Button size="small" variant="secondary" onClick={() => setDec({ order: o, approve: false, note: '' })}>{t('p5.pay.deny')}</Button></>}
            {o.status === 'pending' && o.method === 'bank' && <Button size="small" variant="secondary" onClick={async () => { await a2.confirmBank(actor, o); toast(t('p4.bill.confirmed')); load(); }}>{t('p5.pay.confirm')}</Button>}
          </td>}
        </tr>))}</tbody></table></div>
  ));

  return (
    <>
      <h1>{t('p5.pay.h')}</h1>
      <div className="grid three">
        {stat(tk(rep.net), t('p5.pay.net'))}{stat(tk(rep.refunded), t('p5.pay.refunded'))}{stat(rep.pendingRefunds, t('p5.pay.pendingRefunds'), true)}
        {stat(rep.pendingBank, t('p5.pay.pendingBank'), true)}{stat(rep.failed, t('p5.pay.failed'))}{stat(rep.orders, t('p5.pay.orders'))}
      </div>
      <div className="row" role="tablist">{TABS.map((k) => <button key={k} role="tab" aria-selected={tab === k} className={`btn small ${tab === k ? '' : 'secondary'}`} onClick={() => setTab(k)}>{t(`p5.pay.tab.${k}`)}{k === 'refunds' && refunds.length ? ` (${refunds.length})` : ''}</button>)}</div>

      {tab === 'payments' && <>
        <div className="toolbar">
          <Field className="grow" label={t('p5.search')} value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} placeholder={t('p5.pay.search.ph')} />
          <Field as="select" label={t('p5.status')} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}><option value="all">{t('p5.all')}</option>{Object.keys(TONE).map((k) => <option key={k} value={k}>{t(`p4.bill.s.${k}`)}</option>)}</Field>
          <Field as="select" label={t('p4.bill.method')} value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}><option value="all">{t('p5.all')}</option>{['bkash', 'nagad', 'rocket', 'card', 'bank'].map((k) => <option key={k}>{k}</option>)}</Field>
          <Button variant="secondary" onClick={csv}>{t('p5.q.export')}</Button>
        </div>
        <Table rows={shown} withActions />
      </>}
      {tab === 'refunds' && <><p className="muted">{t('p5.pay.refund.p')}</p><Table rows={refunds} withActions /></>}
      {tab === 'revenue' && (
        <div className="grid two">
          <section className="panel"><h2 style={{ fontSize: 'var(--step-1)' }}>{t('p5.pay.daily')}</h2>
            <LineChart label={t('p5.pay.daily')} yMax={Math.max(500, ...rep.series.map((d) => d.y))} series={[{ name: 'Tk', points: rep.series }]} /></section>
          <section className="panel stack"><h2 style={{ fontSize: 'var(--step-1)' }}>{t('p5.pay.bymethod')}</h2>
            <BarList goodAt={0} weakAt={-1} rows={rep.byMethod.map(([k, v]) => ({ label: k, value: Math.round((v / max) * 100), sub: tk(v) }))} /></section>
          <section className="panel stack"><h2 style={{ fontSize: 'var(--step-1)' }}>{t('p5.pay.byplan')}</h2>
            {rep.byPlan.map(([k, v]) => <div key={k} className="row between"><span>{k}</span><b>{tk(v)}</b></div>)}</section>
        </div>
      )}
      {tab === 'usage' && (usage ? (
        <div className="stack">
          <p className="muted">{t('p5.pay.usage.p', { a: usage.realCounts.mcq, b: usage.realCounts.interview, c: usage.realCounts.ielts })}</p>
          <div className="grid three">{stat(usage.totals.mcq, t('p5.pay.u.mcq'))}{stat(usage.totals.interview, t('p5.pay.u.interview'))}{stat(usage.totals.ielts, t('p5.pay.u.ielts'))}</div>
          <section className="panel"><LineChart label={t('p5.pay.tab.usage')} yMax={Math.max(10, ...usage.series.map((d) => d.mcq))}
            series={[{ name: t('p5.pay.u.mcq'), points: usage.series.map((d) => ({ label: d.label, y: d.mcq })) }, { name: t('p5.pay.u.interview'), points: usage.series.map((d) => ({ label: d.label, y: d.interview })) }, { name: t('p5.pay.u.ielts'), points: usage.series.map((d) => ({ label: d.label, y: d.ielts })) }]} /></section>
        </div>) : <Loading />)}

      {dec && <Modal title={t(dec.approve ? 'p5.pay.approve' : 'p5.pay.deny') + ': ' + dec.order.id} onClose={() => setDec(null)}
        actions={<><Button variant="secondary" onClick={() => setDec(null)}>{t('p4.cancel')}</Button><Button disabled={!dec.note.trim()} onClick={async () => { await a2.decideRefund(actor, dec.order, dec.approve, dec.note); toast(t('p5.saved')); setDec(null); load(); }}>{t('p4.confirm')}</Button></>}>
        <p>{dec.order.userName} · {tk(dec.order.amount)}</p>
        <Field as="textarea" rows="3" label={t('p5.reason')} hint={t('p5.reason.req')} value={dec.note} onChange={(e) => setDec({ ...dec, note: e.target.value })} />
      </Modal>}
    </>
  );
}
