import { useState } from 'react';
import { Link } from 'react-router-dom';
import { canClaim, claimDaily, COIN_RULES, getRewards } from '../api/part3';
import { Button, ProgressBar } from './ui';
import { useToast } from './Toast';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';

/** Compact daily-login reward card (dashboard). The full page is /rewards. */
export default function RewardCard() {
  const { t } = useI18n();
  const { user, setUser } = useAuth();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const c = getRewards(user);
  const claim = async () => {
    setBusy(true);
    try {
      const r = await claimDaily(user);
      setUser(r.user);
      toast(t('p3.rw.claimed', { n: r.amount }));
      if (r.wasReset) toast(t('p3.rw.reset'), 'error');
    } finally { setBusy(false); }
  };
  return (
    <div className="panel">
      <div className="row between">
        <h3 style={{ margin: 0 }}>{t('p3.rw.h')}</h3>
        <Link to="/rewards">{t('p3.rw.open')}</Link>
      </div>
      <div className="grid three" style={{ marginTop: '.8rem' }}>
        <div className="stat"><b>{c.balance}</b>{t('p3.rw.coins')}</div>
        <div className="stat"><b>{c.streak}</b>{t('p3.rw.streak')}</div>
        <div>
          <ProgressBar value={c.streak % COIN_RULES.streakGoal} max={COIN_RULES.streakGoal} label={t('p3.rw.goal', { n: COIN_RULES.streakGoal })} />
          <p className="muted" style={{ fontSize: '.8rem', margin: '.4rem 0 0' }}>{t('p3.rw.goal', { n: COIN_RULES.streakGoal })}</p>
        </div>
      </div>
      <div style={{ marginTop: '1rem' }}>
        <Button onClick={claim} loading={busy} disabled={!canClaim(user)}>{canClaim(user) ? t('p3.rw.claim') : t('p3.rw.done')}</Button>
      </div>
    </div>
  );
}
