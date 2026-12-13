import { useState } from 'react';
import * as api from '../api';
import { Badge, Button, Field } from './ui';
import { useToast } from './Toast';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';

/** FR-1.5: optional two-factor login for organization admins. */
export default function TwoFactorPanel() {
  const { t } = useI18n();
  const { user, setUser } = useAuth();
  const toast = useToast();
  const [sent, setSent] = useState(false);
  const [otp, setOtp] = useState('');
  const [err, setErr] = useState('');
  const [codes, setCodes] = useState(null);
  const [busy, setBusy] = useState(false);
  const on = !!user.twoFactor;

  const send = async () => { setBusy(true); await api.sendOtp(user.orgInfo?.phone || user.contact); setSent(true); setBusy(false); };
  const confirm = async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    try {
      if (on) { setUser(await api.disableTwoFactor(user.id, otp)); setCodes(null); toast(t('p6.2fa.off.done')); }
      else { const r = await api.enableTwoFactor(user.id, otp); setUser(r.user); setCodes(r.codes); toast(t('p6.2fa.on.done')); }
      setSent(false); setOtp('');
    } catch (ex) { setErr(ex.message); } finally { setBusy(false); }
  };

  return (
    <div className="panel">
      <div className="row between"><h3 style={{ margin: 0 }}>{t('p6.2fa.h')}</h3><Badge tone={on ? '' : 'amber'}>{t(on ? 'p6.on' : 'p6.off')}</Badge></div>
      <p className="muted">{t('p6.2fa.p', { to: user.orgInfo?.phone || user.contact })}</p>
      {on && <p className="muted">{t('p6.2fa.left', { n: user.twoFactor.backup.length })}</p>}
      {codes && (
        <div className="panel rule" style={{ marginBottom: '1rem' }}>
          <strong>{t('p6.2fa.backup')}</strong>
          <p style={{ fontFamily: 'monospace', whiteSpace: 'pre-line', margin: '.5rem 0 0' }}>{codes.join('\n')}</p>
        </div>
      )}
      {sent ? (
        <form onSubmit={confirm}>
          <Field label={t('p6.2fa.code')} inputMode="numeric" maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value)} error={err} hint={t('auth.otp.demo', { code: api.OTP_DEMO })} />
          <div className="row"><Button loading={busy} disabled={otp.length < 6}>{t('p4.confirm')}</Button><Button type="button" variant="ghost" onClick={() => { setSent(false); setOtp(''); setErr(''); }}>{t('p4.cancel')}</Button></div>
        </form>
      ) : <Button variant={on ? 'secondary' : 'primary'} loading={busy} onClick={send}>{t(on ? 'p6.2fa.disable' : 'p6.2fa.enable')}</Button>}
    </div>
  );
}
