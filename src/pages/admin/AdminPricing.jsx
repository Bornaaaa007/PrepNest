import { useCallback, useEffect, useState } from 'react';
import * as a2 from '../../api/admin2';
import { Button, Field, Loading, Modal } from '../../components/ui';
import { useToast } from '../../components/Toast';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../i18n';

const COIN_FIELDS = ['baseDaily', 'streakBonusPerDay', 'maxDaily', 'graceDays', 'streakGoal', 'profile', 'mcqSession', 'interviewSession', 'invite', 'invited', 'redeemMcq', 'redeemInterview'];
const QUOTA_FIELDS = ['freeMcq', 'freeInterview', 'freeIelts', 'unlockMcq', 'unlockInterview'];
const TABS = ['plans', 'org', 'quotas', 'coins'];

export default function AdminPricing() {
  const { t } = useI18n();
  const { user: actor } = useAuth();
  const toast = useToast();
  const [cfg, setCfg] = useState(null);
  const [tab, setTab] = useState('plans');
  const [bad, setBad] = useState([]);
  const [reset, setReset] = useState(false);
  const load = useCallback(() => a2.getConfig().then(setCfg), []);
  useEffect(() => { load(); }, [load]);
  if (!cfg) return <Loading />;
  const patch = (section, v) => setCfg({ ...cfg, [section]: v });
  const edit = (section, id, k, val) => patch(section, cfg[section].map((p) => (p.id === id ? { ...p, [k]: val } : p)));
  const save = async (section, summary) => {
    const value = cfg[section];
    const num = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v)) ? Number(v) : v]));
    const cleaned = Array.isArray(value) ? value.map((p) => ({ ...p, ...Object.fromEntries(['price', 'mcq', 'interview', 'ielts', 'seats', 'days'].filter((k) => p[k] !== undefined).map((k) => [k, p[k] === '' ? NaN : Number(p[k])])) })) : num(value);
    try { await a2.saveConfig(actor, section, cleaned, summary); setBad([]); toast(t('p5.saved')); load(); } catch (e) { setBad(e.message.split(',')); toast(t('p5.price.invalid'), 'error'); }
  };
  const err = (k) => (bad.includes(k) ? t('p5.price.whole') : undefined);

  const planTable = (section, fields) => (
    <div className="scroll-x"><table className="table">
      <thead><tr><th>{t('p5.price.name')}</th>{fields.map((f) => <th key={f}>{t(`p5.price.f.${f}`)}</th>)}<th>{t('p5.price.active')}</th></tr></thead>
      <tbody>{cfg[section].map((p) => (
        <tr key={p.id}>
          <td><Field aria-label={t('p5.price.name')} value={p.en} onChange={(e) => edit(section, p.id, 'en', e.target.value)} /><small className="muted">{p.id}</small></td>
          {fields.map((f) => <td key={f} style={{ minWidth: 90 }}><Field aria-label={t(`p5.price.f.${f}`)} type="number" min="0" value={p[f] ?? 0} error={err(`${p.id}:${f}`)} onChange={(e) => edit(section, p.id, f, e.target.value)} /></td>)}
          <td><input type="checkbox" aria-label={t('p5.price.active')} checked={p.active !== false} onChange={(e) => edit(section, p.id, 'active', e.target.checked)} /></td>
        </tr>))}
      </tbody></table></div>
  );
  const kv = (section, fields, labelKey) => (
    <div className="grid two">
      {fields.map((k) => <Field key={k} type="number" min="0" label={t(`${labelKey}.${k}`)} value={cfg[section][k]} error={err(k) || (bad.includes(k) ? t('p5.price.whole') : undefined)}
        onChange={(e) => patch(section, { ...cfg[section], [k]: e.target.value })} />)}
    </div>
  );
  return (
    <>
      <div className="row between"><h1>{t('p5.price.h')}</h1><Button variant="secondary" onClick={() => setReset(true)}>{t('p5.price.reset')}</Button></div>
      <p className="panel rule">{t('p5.price.note')}</p>
      <div className="row" role="tablist">{TABS.map((k) => <button key={k} role="tab" aria-selected={tab === k} className={`btn small ${tab === k ? '' : 'secondary'}`} onClick={() => { setTab(k); setBad([]); }}>{t(`p5.price.tab.${k}`)}</button>)}</div>
      {tab === 'plans' && <><p className="muted">{t('p5.price.plans.p')}</p>{planTable('plans', ['price', 'mcq', 'interview', 'ielts'])}<div><Button onClick={() => save('plans', 'Personal plans')}>{t('p5.save')}</Button></div></>}
      {tab === 'org' && <>
        {planTable('orgPlans', ['price', 'seats', 'mcq', 'interview', 'days'])}
        <h2 style={{ fontSize: 'var(--step-1)' }}>{t('p5.price.topup')}</h2>{kv('topup', ['seat', 'interview', 'mcq'], 'p5.price.topup')}
        <div className="row"><Button onClick={async () => { await save('orgPlans', 'Organization plans'); await save('topup', 'Top-up prices'); }}>{t('p5.save')}</Button></div></>}
      {tab === 'quotas' && <>{kv('quotas', QUOTA_FIELDS, 'p5.price.q')}<div><Button onClick={() => save('quotas', 'Free quotas and unlock rules')}>{t('p5.save')}</Button></div></>}
      {tab === 'coins' && <><p className="muted">{t('p5.price.coins.p')}</p>{kv('coins', COIN_FIELDS, 'p5.price.c')}<div><Button onClick={() => save('coins', 'Coin and streak rules')}>{t('p5.save')}</Button></div></>}
      {reset && <Modal title={t('p5.price.reset')} onClose={() => setReset(false)} actions={<><Button variant="secondary" onClick={() => setReset(false)}>{t('p4.cancel')}</Button><Button onClick={async () => { await a2.resetConfig(actor); setReset(false); toast(t('p5.saved')); load(); }}>{t('p4.confirm')}</Button></>}><p>{t('p5.price.reset.p')}</p></Modal>}
    </>
  );
}
