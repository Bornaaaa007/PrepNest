import { inviteCode, listFriends, MAX_REWARDED } from '../api/invites';
import { COIN_RULES } from '../api/part3';
import { Badge, Button } from './ui';
import { useToast } from './Toast';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';

export default function InviteCard() {
  const { t } = useI18n();
  const { user } = useAuth();
  const toast = useToast();
  const code = inviteCode(user);
  const link = `${window.location.origin}/signup/personal?invite=${code}`;
  const friends = listFriends(user);
  const bonusWaiting = !!user.invitedBy && !user.invitePaid;
  const copy = async () => { try { await navigator.clipboard.writeText(link); toast(t('p2.copied')); } catch { toast(t('p8.inv.copyfail'), 'error'); } };
  const share = () => navigator.share({ title: 'VivaMaze', text: t('p8.inv.share'), url: link }).catch(() => {});
  return (
    <div className="panel stack">
      <h3 style={{ margin: 0 }}>{t('p8.inv.h')}</h3>
      <p className="muted" style={{ margin: 0 }}>{t('p8.inv.p', { a: COIN_RULES.invite, b: COIN_RULES.invited, m: MAX_REWARDED })}</p>
      {bonusWaiting && <p style={{ margin: 0 }}><Badge tone="amber">{t('p8.inv.pending', { b: COIN_RULES.invited })}</Badge></p>}
      <input className="input" readOnly value={link} aria-label={t('p8.inv.link')} onFocus={(e) => e.target.select()} />
      <div className="row">
        <Button size="small" onClick={copy}>{t('p2.copy')}</Button>
        {typeof navigator.share === 'function' && <Button size="small" variant="secondary" onClick={share}>{t('p8.inv.sharebtn')}</Button>}
      </div>
      {friends.length > 0 && (
        <ul style={{ paddingLeft: '1.2rem', margin: 0 }}>
          {friends.map((f) => <li key={f.id}>{f.name} <Badge tone={f.rewarded ? '' : 'amber'}>{t(f.rewarded ? 'p8.inv.done' : 'p8.inv.waiting')}</Badge></li>)}
        </ul>
      )}
    </div>
  );
}
