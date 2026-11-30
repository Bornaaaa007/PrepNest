import { useState } from 'react';
import { advanceDemoDay, canClaim, chooseStreakReward, claimDaily, COIN_RULES, dayKey, demoSetStreak, getRewards, redeem } from '../api/part3';
import { Badge, Button, EmptyState, ProgressBar } from '../components/ui';
import { useToast } from '../components/Toast';
import InviteCard from '../components/InviteCard';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';

/** Coins, daily streak calendar, redeem and history (requirements 4.9, FR-9.7). */
export default function Rewards() {
  const { t, msg } = useI18n();
  const { user, setUser } = useAuth();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [, force] = useState(0);
  const c = getRewards(user);
  const claimed = new Set(c.claimed);
  const days = Array.from({ length: 30 }, (_, i) => dayKey(i - 29)); // last 30 days, Bangladesh time

  const claim = async () => {
    setBusy(true);
    try {
      const r = await claimDaily(user);
      setUser(r.user); toast(t('p3.rw.claimed', { n: r.amount }));
      if (r.wasReset) toast(t('p3.rw.reset'), 'error');
      if (r.goalHit) toast(t('p3.rw.goalhit'));
    } finally { setBusy(false); }
  };
  const redeemFor = async (which) => {
    try { setUser(await redeem(user, which)); toast(t('p3.rw.redeemed')); } catch { toast(t('p3.rw.funds'), 'error'); }
  };

  return (
    <div className="page container stack">
      <h1 style={{ fontSize: 'var(--step-3)' }}>{t('p3.rw.page')}</h1>

      <div className="grid three">
        <div className="stat"><b>{c.balance}</b>{t('p3.rw.coins')}</div>
        <div className="stat"><b>{c.streak}</b>{t('p3.rw.streak')}</div>
        <div className="stat"><b>{c.best}</b>{t('p3.rw.best')}</div>
      </div>

      {c.pendingFree > 0 && (
        <div className="panel lift">
          <h3>{t('p3.rw.free.h')}</h3>
          <p>{t('p3.rw.free.p', { n: COIN_RULES.streakGoal })}</p>
          <div className="row">
            <Button onClick={async () => setUser(await chooseStreakReward(user, 'mcq'))}>{t('p3.rw.free.mcq')}</Button>
            <Button variant="secondary" onClick={async () => setUser(await chooseStreakReward(user, 'interview'))}>{t('p3.rw.free.int')}</Button>
          </div>
        </div>
      )}

      <div className="panel">
        <div className="row between">
          <div><h3 style={{ margin: 0 }}>{t('p3.rw.daily')}</h3><p className="muted" style={{ margin: 0 }}>{t('p3.rw.daily.p', { a: COIN_RULES.baseDaily, m: COIN_RULES.maxDaily })}</p></div>
          <Button onClick={claim} loading={busy} disabled={!canClaim(user)}>{canClaim(user) ? t('p3.rw.claim') : t('p3.rw.done')}</Button>
        </div>
        <div style={{ margin: '1rem 0 .3rem' }}>
          <ProgressBar value={c.streak % COIN_RULES.streakGoal} max={COIN_RULES.streakGoal} label={t('p3.rw.goal', { n: COIN_RULES.streakGoal })} />
          <p className="muted" style={{ margin: '.3rem 0 0' }}>{t('p3.rw.goal', { n: COIN_RULES.streakGoal })} · {t('p3.rw.rule', { g: COIN_RULES.graceDays })}</p>
        </div>
        <div className="cal" role="list" aria-label={t('p3.rw.cal')}>
          {days.map((d) => <span key={d} role="listitem" className={`${claimed.has(d) ? 'on' : ''} ${d === dayKey() ? 'today' : ''}`} title={d} aria-label={`${d}: ${claimed.has(d) ? t('p3.rw.cal.yes') : t('p3.rw.cal.no')}`}>{Number(d.slice(8))}</span>)}
        </div>
      </div>

      <div className="grid two">
        <div className="panel">
          <h3>{t('p3.rw.redeem')}</h3>
          <p className="muted">{t('p3.rw.redeem.p')}</p>
          <div className="stack">
            <div className="row between"><span>{t('p3.rw.r.mcq', { n: COIN_RULES.redeemMcq })}</span><Button size="small" variant="secondary" disabled={c.balance < COIN_RULES.redeemMcq} onClick={() => redeemFor('mcq')}>{t('p3.rw.redeem.btn')}</Button></div>
            <div className="row between"><span>{t('p3.rw.r.int', { n: COIN_RULES.redeemInterview })}</span><Button size="small" variant="secondary" disabled={c.balance < COIN_RULES.redeemInterview} onClick={() => redeemFor('interview')}>{t('p3.rw.redeem.btn')}</Button></div>
          </div>
        </div>
        <div className="panel">
          <h3>{t('p3.rw.ways')}</h3>
          <ul style={{ paddingLeft: '1.2rem', margin: 0 }}>
            <li>{t('p3.rw.w.daily')}</li>
            <li>{t('p3.rw.w.mcq', { n: COIN_RULES.mcqSession })}</li>
            <li>{t('p3.rw.w.int', { n: COIN_RULES.interviewSession })}</li>
            <li>{t('p3.rw.w.profile', { n: COIN_RULES.profile })}</li>
          </ul>
        </div>
      </div>

      <InviteCard />

      <h2 style={{ fontSize: 'var(--step-2)' }}>{t('p3.rw.history')}</h2>
      {c.history.length === 0 ? <EmptyState title={t('p3.rw.history.empty')} /> : (
        <div className="scroll-x"><table className="table">
          <thead><tr><th>{t('res.date')}</th><th>{t('p3.rw.what')}</th><th>{t('p3.rw.coins')}</th></tr></thead>
          <tbody>{c.history.slice(0, 20).map((h) => <tr key={h.id}><td>{new Date(h.at).toLocaleDateString()}</td><td>{msg(h.label)}</td><td><Badge tone={h.amount < 0 ? 'amber' : ''}>{h.amount > 0 ? '+' : ''}{h.amount}</Badge></td></tr>)}</tbody>
        </table></div>
      )}

      <details className="panel">
        <summary>{t('p3.rw.demo')}</summary>
        <p className="muted">{t('p3.rw.demo.p')}</p>
        <div className="row">
          <Button size="small" variant="secondary" onClick={() => { advanceDemoDay(); force((n) => n + 1); toast(t('p3.rw.demo.day')); }}>{t('p3.rw.demo.next')}</Button>
          <Button size="small" variant="secondary" onClick={async () => { setUser(await demoSetStreak(user, COIN_RULES.streakGoal - 1)); toast(t('p3.rw.demo.set', { n: COIN_RULES.streakGoal - 1 })); }}>{t('p3.rw.demo.streak', { n: COIN_RULES.streakGoal - 1 })}</Button>
        </div>
      </details>
    </div>
  );
}
