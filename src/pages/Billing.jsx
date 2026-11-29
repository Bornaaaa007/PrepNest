import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { listOrders } from '../api/part2';
import * as p4 from '../api/part4';
import { Badge, Button, EmptyState, Loading, Modal } from '../components/ui';
import { useToast } from '../components/Toast';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';

const tone = { paid: '', pending: 'amber', failed: 'red', refund_requested: 'amber' };
const date = (ts) => new Date(ts).toLocaleDateString();

/** Payment history (FR-10.3, 10.4): receipts, failed attempts, refund requests, renewal dates. Also used inside the org portal. */
export function BillingTable({ compact }) {
  const { t, tr } = useI18n();
  const { user, setUser } = useAuth();
  const toast = useToast();
  const [orders, setOrders] = useState(null);
  const [refund, setRefund] = useState(null);
  const load = useCallback(() => listOrders(user.id).then(setOrders), [user.id]);
  useEffect(() => { load(); }, [load]);
  if (!orders) return <Loading />;
  if (!orders.length) return <EmptyState title={t('p4.bill.empty')} text={t('p4.bill.empty.p')} action={<Button to={user.role === 'org' ? '/org' : '/pricing'}>{user.role === 'org' ? t('p4.org.tab.plan') : t('nav.pricing')}</Button>} />;
  return (
    <>
      <div className="scroll-x"><table className="table">
        <thead><tr><th>{t('res.date')}</th><th>{t('p2.order')}</th><th>{t('p4.bill.item')}</th><th>{t('p4.bill.method')}</th><th>{t('p4.bill.amount')}</th><th>{t('p2.status')}</th><th /></tr></thead>
        <tbody>{orders.map((o) => {
          const p = p4.planName(o);
          return (
            <tr key={o.id}>
              <td>{date(o.at)}</td><td>{o.id}</td>
              <td>{o.planId === 'topup' ? t('p4.org.topup') : tr(p)}{o.expiresAt && o.status === 'paid' && <div className="muted" style={{ fontSize: '.8rem' }}>{t('p4.bill.renews', { d: date(o.expiresAt) })}</div>}</td>
              <td>{t(`p2.m.${o.method}`)}</td><td>Tk {o.amount}</td>
              <td><Badge tone={tone[o.status]}>{t(`p4.bill.s.${o.status}`)}</Badge></td>
              <td className="row" style={{ gap: '.4rem' }}>
                {o.status === 'paid' && <Link to={`/billing/invoice/${o.id}`}>{t('p4.bill.invoice')}</Link>}
                {o.status === 'pending' && <Button size="small" variant="secondary" onClick={async () => { const u = await p4.confirmBankOrder(o.id); if (u && u.id === user.id) setUser(u); toast(t('p4.bill.confirmed')); load(); }}>{t('p4.bill.confirm')}</Button>}
                {o.status === 'paid' && !compact && <Button size="small" variant="ghost" onClick={() => setRefund(o)}>{t('p4.bill.refund')}</Button>}
                {o.status === 'failed' && !o.org && <Button to={`/checkout/${o.planId}`} size="small" variant="secondary">{t('p2.retry')}</Button>}
              </td>
            </tr>
          );
        })}</tbody>
      </table></div>
      {refund && (
        <Modal title={t('p4.bill.refund')} onClose={() => setRefund(null)} actions={<><Button variant="ghost" onClick={() => setRefund(null)}>{t('p4.cancel')}</Button><Button onClick={async () => { await p4.requestRefund(refund.id); setRefund(null); toast(t('p4.bill.refund.sent')); load(); }}>{t('p4.bill.refund.go')}</Button></>}>
          <p>{t('p4.bill.refund.p')}</p>
        </Modal>
      )}
    </>
  );
}

export default function Billing() {
  const { t } = useI18n();
  return (
    <div className="page container stack">
      <h1 style={{ fontSize: 'var(--step-3)', margin: 0 }}>{t('p4.bill.h')}</h1>
      <p className="muted">{t('p4.bill.sub')}</p>
      <BillingTable />
    </div>
  );
}

/** Printable invoice. Use the browser's "Save as PDF" in the print dialog. */
export function Invoice() {
  const { id } = useParams();
  const { t, tr } = useI18n();
  const { user } = useAuth();
  const [o, setO] = useState(undefined);
  useEffect(() => { p4.getOrder(id).then(setO); }, [id]);
  if (o === undefined) return <Loading />;
  if (!o || o.userId !== user.id) return <div className="page narrow"><EmptyState title={t('p4.bill.missing')} action={<Button to={user.role === 'org' ? '/org' : '/billing'}>{t('p4.bill.h')}</Button>} /></div>;
  const { net, vat, total } = p4.invoiceParts(o.amount);
  const p = p4.planName(o);
  const billTo = user.role === 'org' ? user.orgInfo.name : user.name;
  return (
    <div className="page narrow stack">
      <div className="row between no-print"><Link to={user.role === 'org' ? '/org' : '/billing'}>← {t('p4.bill.h')}</Link><Button onClick={() => window.print()}>{t('p4.bill.print')}</Button></div>
      <div className="panel lift invoice stack">
        <div className="row between"><h1 style={{ fontSize: 'var(--step-3)', margin: 0 }}>{t('p4.bill.invoice')}</h1><Badge>{t('p4.bill.s.paid')}</Badge></div>
        <div className="grid two">
          <div><b>VivaMaze</b><div className="muted">Dhaka, Bangladesh</div></div>
          <div><b>{t('p4.bill.to')}</b><div>{billTo}</div><div className="muted">{user.contact}</div></div>
        </div>
        <div className="muted">{t('p2.order')}: {o.id} · {date(o.paidAt || o.at)} · {t(`p2.m.${o.method}`)}</div>
        <table className="table"><thead><tr><th>{t('p4.bill.item')}</th><th style={{ textAlign: 'right' }}>Tk</th></tr></thead>
          <tbody>
            <tr><td>{o.planId === 'topup' ? `${t('p4.org.topup')} (${o.note})` : tr(p)}</td><td style={{ textAlign: 'right' }}>{net.toFixed(2)}</td></tr>
            <tr><td>{t('p4.bill.vat', { n: 15 })}</td><td style={{ textAlign: 'right' }}>{vat.toFixed(2)}</td></tr>
            <tr><td><b>{t('p4.bill.total')}</b></td><td style={{ textAlign: 'right' }}><b>{total.toFixed(2)}</b></td></tr>
          </tbody></table>
        <p className="muted" style={{ fontSize: '.8rem' }}>{t('p4.bill.vat.note')}</p>
      </div>
    </div>
  );
}
