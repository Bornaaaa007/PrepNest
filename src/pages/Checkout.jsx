import { useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { METHODS, PLANS, audienceOf, payForPlan } from '../api/part2';
import { Badge, Button, Field } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';

const isPhone = (v) => /^(\+?88)?01[3-9]\d{8}$/.test(v.replace(/[\s-]/g, ''));
const wallets = ['bkash', 'nagad', 'rocket'];

export default function Checkout() {
  const { planId } = useParams();
  const { t, tr, msg } = useI18n();
  const { user, setUser } = useAuth();
  const plan = PLANS.find((p) => p.id === planId && p.active !== false && p.aud === audienceOf(user));
  const [method, setMethod] = useState('bkash');
  const [account, setAccount] = useState('');
  const [status, setStatus] = useState('form'); // form | processing | success | failed
  const [error, setError] = useState('');
  const [order, setOrder] = useState(null);
  if (!plan) return <Navigate to="/pricing" replace />;

  const validate = () => {
    if (wallets.includes(method) && !isPhone(account)) return t('err.phone');
    if (method === 'card' && account.replace(/\s/g, '').length !== 16) return t('p2.err.card');
    return '';
  };
  const pay = async () => {
    const v = validate();
    if (v) { setError(v); return; }
    setError(''); setStatus('processing');
    try {
      const res = await payForPlan(user, plan.id, method, { account: account.replace(/\s/g, '') });
      setUser(res.user); setOrder(res.order); setStatus('success');
    } catch (e) { setError(e.code === 'declined' ? t('p2.declined') : e.message); setStatus('failed'); }
  };

  if (status === 'success') return (
    <div className="page narrow stack">
      <div className="panel lift">
        <Badge tone={order.status === 'paid' ? '' : 'amber'}>{t(`p2.status.${order.status}`)}</Badge>
        <h1 style={{ fontSize: 'var(--step-3)', marginTop: '.6rem' }}>{order.status === 'paid' ? t('p2.ok.h') : t('p2.pending.h')}</h1>
        <p>{order.status === 'paid' ? tr({ en: `${plan.en} is now on your account.`, bn: `${plan.bn} আপনার অ্যাকাউন্টে যোগ হয়েছে।` }) : t('p2.pending.p')}</p>
        <p className="muted">{t('p2.order')}: {order.id} · Tk {order.amount} · {t(`p2.m.${order.method}`)}</p>
        <div className="row"><Button to="/dashboard">{t('nav.dashboard')}</Button>{order.status === 'paid' && <Button to={`/billing/invoice/${order.id}`} variant="secondary">{t('p4.bill.invoice')}</Button>}</div>
      </div>
    </div>
  );

  return (
    <div className="page narrow stack">
      <h1 style={{ fontSize: 'var(--step-3)' }}>{t('p2.checkout')}</h1>
      <div className="panel rule row between">
        <div><strong>{tr(plan)}</strong><div className="muted">{plan.courses ? tr({ en: `${plan.courses} course(s)`, bn: `${plan.courses}টি কোর্স` }) : tr({ en: `${plan.interview} interview(s), ${plan.unlimited ? 'unlimited' : plan.mcq} MCQ, ${plan.coding} coding`, bn: `${plan.interview}টি ইন্টারভিউ, ${plan.unlimited ? 'আনলিমিটেড' : plan.mcq} MCQ, ${plan.coding}টি কোডিং` })}</div></div>
        <b style={{ font: '800 1.6rem var(--font-head)' }}>Tk {plan.price}</b>
      </div>

      <p className="muted">{tr({ en: 'Sandbox payment: no real money is taken. A number ending in 0000 is declined.', bn: 'স্যান্ডবক্স পেমেন্ট: আসল টাকা কাটা হবে না। 0000 দিয়ে শেষ হওয়া নম্বর প্রত্যাখ্যাত হবে।' })}</p>
      <h3>{t('p2.method')}</h3>
      <div className="option-list" role="radiogroup" aria-label={t('p2.method')}>
        {METHODS.map((m) => (
          <button key={m} role="radio" aria-checked={method === m} className={`choice ${method === m ? 'selected' : ''}`} onClick={() => { setMethod(m); setError(''); setStatus('form'); }}>{t(`p2.m.${m}`)}</button>
        ))}
      </div>

      {wallets.includes(method) && <Field label={t('p2.wallet.no')} value={account} onChange={(e) => setAccount(e.target.value)} inputMode="tel" hint={t('p2.demo')} error={status !== 'failed' ? error : ''} />}
      {method === 'card' && <Field label={t('p2.card.no')} value={account} onChange={(e) => setAccount(e.target.value)} inputMode="numeric" placeholder="0000 0000 0000 0000" hint={t('p2.demo')} error={status !== 'failed' ? error : ''} />}
      {method === 'bank' && <div className="panel"><p style={{ margin: 0 }}>{t('p2.bank.p')}</p></div>}

      {status === 'failed' && <div className="panel rule" role="alert" style={{ borderLeftColor: 'var(--red)' }}><strong>{t('p2.failed')}</strong><p style={{ margin: '.3rem 0 0' }}>{msg(error)}</p></div>}

      <Button loading={status === 'processing'} onClick={pay}>{status === 'failed' ? t('p2.retry') : t('p2.pay', { n: plan.price })}</Button>
      <Link to="/pricing">{t('auth.back')}</Link>
    </div>
  );
}