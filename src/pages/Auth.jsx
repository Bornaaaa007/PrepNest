import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import * as api from '../api';
import { cloudEnabled, supabase } from '../lib/supabase';
import { findInviter } from '../api/invites';
import { Button, Field, OtpInput } from '../components/ui';
import { useToast } from '../components/Toast';
import { useAuth } from '../context/AuthContext';
import { LogoField } from '../components/OrgLogo';
import { useI18n } from '../i18n';

const isPhone = (v) => /^(\+?88)?01[3-9]\d{8}$/.test(v.replace(/[\s-]/g, ''));
const isEmail = (v) => /^\S+@\S+\.\S+$/.test(v);
export const isContact = (v) => isPhone(v) || isEmail(v);
const home = (u) => (u.role === 'admin' ? '/admin' : u.role === 'org' ? '/org' : u.prep ? '/dashboard' : '/onboarding');

function GoogleButton() {
  const { t } = useI18n();
  const { signIn } = useAuth();
  const nav = useNavigate();
  const [busy, setBusy] = useState(false);
  return (
    <Button variant="secondary" block loading={busy} onClick={async () => { setBusy(true); const u = await api.googleSignIn(); signIn(u); nav(home(u)); }}>
      {t('auth.google')}
    </Button>
  );
}

export function ChooseAccount() {
  const { t } = useI18n();
  const nav = useNavigate();
  return (
    <div className="stack">
      <h1 style={{ fontSize: 'var(--step-3)' }}>{t('auth.choose.h')}</h1>
      <div className="choice-grid">
        <button className="choice" onClick={() => nav('/signup/personal')}>
          <h3>{t('auth.personal')}</h3><p className="muted" style={{ margin: 0 }}>{t('auth.personal.p')}</p>
        </button>
        <button className="choice" onClick={() => nav('/signup/organization')}>
          <h3>{t('auth.org')}</h3><p className="muted" style={{ margin: 0 }}>{t('auth.org.p')}</p>
        </button>
      </div>
      <p>{t('auth.have')} <Link to="/login">{t('nav.login')}</Link></p>
    </div>
  );
}

export function Login() {
  const { t } = useI18n();
  const { signIn } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [f, setF] = useState({ id: '', pw: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [second, setSecond] = useState(false); // two-factor step
  const [otp, setOtp] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    setErr(''); setBusy(true);
    try {
      const u = await api.login(f.id, f.pw, second ? otp.trim() : undefined);
      signIn(u);
      nav(loc.state?.from && u.role === 'personal' ? loc.state.from : home(u), { replace: true });
    } catch (ex) {
      if (ex.code === '2fa') setSecond(true); else setErr(ex.message);
    } finally { setBusy(false); }
  };
  if (second) return (
    <form onSubmit={submit} className="stack">
      <h1 style={{ fontSize: 'var(--step-3)' }}>{t('p6.2fa.h')}</h1>
      <p>{t('p6.2fa.login')}</p>
      <Field label={t('p6.2fa.code')} value={otp} onChange={(e) => setOtp(e.target.value)} error={err} autoComplete="one-time-code" autoFocus />
      <p className="hint muted">{t('auth.otp.demo', { code: api.OTP_DEMO })}</p>
      <Button block loading={busy} disabled={otp.trim().length < 6}>{t('auth.otp.cta')}</Button>
      <Button type="button" variant="ghost" onClick={() => { setSecond(false); setOtp(''); setErr(''); }}>{t('auth.back')}</Button>
    </form>
  );
  return (
    <form onSubmit={submit} noValidate>
      <h1 style={{ fontSize: 'var(--step-3)' }}>{t('auth.login.h')}</h1>
      <Field label={t('auth.contact')} value={f.id} onChange={(e) => setF({ ...f, id: e.target.value })} autoComplete="username" required />
      <Field label={t('auth.password')} type="password" value={f.pw} onChange={(e) => setF({ ...f, pw: e.target.value })} autoComplete="current-password" error={err} required />
      <div className="row between" style={{ marginBottom: '1rem' }}><Link to="/forgot">{t('auth.forgot')}</Link></div>
      <Button block loading={busy} disabled={!f.id || !f.pw}>{t('nav.login')}</Button>
      <div className="divider">{t('auth.or')}</div>
      <GoogleButton />
      <p style={{ marginTop: '1.2rem' }}>{t('auth.new')} <Link to="/join">{t('nav.signup')}</Link></p>
    </form>
  );
}

export function SignupPersonal() {
  const { t, msg } = useI18n();
  const { signIn } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const [step, setStep] = useState('form');
  const [params] = useSearchParams();
  const invite = params.get('invite') || '';
  const inviter = invite ? findInviter(invite) : null;
  const [f, setF] = useState({ name: '', contact: '', password: '', referral: '', kind: new URLSearchParams(window.location.search).get('kind') === 'student' ? 'student' : 'candidate' });
  const [ref, setRef] = useState(null); // {valid, reason, org}
  const [seen, setSeen] = useState(false);
  const [errs, setErrs] = useState({});
  const [otp, setOtp] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const checkRef = async () => {
    if (!f.referral.trim()) { setRef(null); return; }
    setRef(await api.validateReferral(f.referral));
  };

  const submit = async (e) => {
    e.preventDefault();
    const er = {};
    if (f.name.trim().length < 2) er.name = t('err.name');
    if (!isContact(f.contact)) er.contact = t('err.contact');
    if (f.password.length < 8) er.password = t('err.password');
    if (ref?.valid && !seen) er.referral = t('err.consent');
    setErrs(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    try { await api.sendOtp(f.contact); setStep('otp'); } catch (ex) { setErrs({ contact: ex.message }); } finally { setBusy(false); }
  };

  const verify = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.verifyOtp(f.contact, otp);
      const u = await api.signupPersonal({ ...f, referral: ref?.valid ? f.referral : '', invite });
      signIn(u);
      toast(t('auth.welcome'));
      nav('/onboarding');
    } catch (ex) { setErrs({ otp: ex.message }); } finally { setBusy(false); }
  };

  if (step === 'otp') {
    return (
      <form onSubmit={verify} className="stack">
        <h1 style={{ fontSize: 'var(--step-3)' }}>{t('auth.otp.h')}</h1>
        <p>{t('auth.otp.p', { to: f.contact })}</p>
        <OtpInput value={otp} onChange={setOtp} />
        {errs.otp && <p className="err" role="alert" style={{ color: 'var(--red)', fontWeight: 600 }}>{msg(errs.otp)}</p>}
        <p className="hint muted">{t('auth.otp.demo', { code: api.OTP_DEMO })}</p>
        <Button block loading={busy} disabled={otp.length < 6}>{t('auth.otp.cta')}</Button>
        <Button type="button" variant="ghost" onClick={() => setStep('form')}>{t('auth.back')}</Button>
      </form>
    );
  }

  const refMsg = ref && !ref.valid ? t(`ref.${ref.reason}`) : null;
  return (
    <form onSubmit={submit} noValidate>
      <h1 style={{ fontSize: 'var(--step-3)' }}>{t('auth.personal.h')}</h1>
      {invite && <p className="panel rule">{inviter ? t('p8.inv.from', { name: inviter.name.split(' ')[0] }) : t('p8.inv.invalid')}</p>}
      <Field label={t('p21.kind')} as="select" value={f.kind} onChange={set('kind')} hint={t(`p21.kind.${f.kind}.hint`)}>
        <option value="candidate">{t('p21.kind.candidate')}</option>
        <option value="student">{t('p21.kind.student')}</option>
      </Field>
      <Field label={t('auth.name')} value={f.name} onChange={set('name')} error={errs.name} autoComplete="name" />
      <Field label={t('auth.contact')} hint={t('auth.contact.hint')} value={f.contact} onChange={set('contact')} error={errs.contact} autoComplete="username" />
      <Field label={t('auth.password')} hint={t('auth.password.hint')} type="password" value={f.password} onChange={set('password')} error={errs.password} autoComplete="new-password" />
      <Field label={t('auth.referral')} hint={t('auth.referral.hint')} value={f.referral} onChange={(e) => { set('referral')(e); setRef(null); setSeen(false); }} onBlur={checkRef} error={errs.referral || refMsg} />
      {ref?.valid && (
        <div className="panel rule" style={{ marginBottom: '1rem' }}>
          <strong>{t('ref.ok', { org: ref.org })}</strong>
          <p style={{ margin: '.4rem 0' }}>{t('ref.visible')}</p>
          <label className="check"><input type="checkbox" checked={seen} onChange={(e) => setSeen(e.target.checked)} /><span>{t('ref.agree')}</span></label>
        </div>
      )}
      <Button block loading={busy}>{t('auth.send')}</Button>
      <div className="divider">{t('auth.or')}</div>
      <GoogleButton />
      <p style={{ marginTop: '1.2rem' }}>{t('auth.have')} <Link to="/login">{t('nav.login')}</Link></p>
    </form>
  );
}

export function SignupOrg() {
  const { t } = useI18n();
  const { signIn } = useAuth();
  const nav = useNavigate();
  const [f, setF] = useState({ orgName: '', contactPerson: '', phone: '', email: '', address: '', license: '', password: '', logo: '' });
  const [errs, setErrs] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault();
    const er = {};
    if (f.orgName.trim().length < 2) er.orgName = t('err.required');
    if (f.contactPerson.trim().length < 2) er.contactPerson = t('err.required');
    if (!isPhone(f.phone)) er.phone = t('err.phone');
    if (!isEmail(f.email)) er.email = t('err.email');
    if (f.address.trim().length < 5) er.address = t('err.required');
    if (f.password.length < 8) er.password = t('err.password');
    setErrs(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    try { const u = await api.signupOrg(f); signIn(u); nav('/org'); } catch (ex) { setErrs({ email: ex.message }); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} noValidate>
      <h1 style={{ fontSize: 'var(--step-3)' }}>{t('auth.org.h')}</h1>
      <Field label={t('org.name')} value={f.orgName} onChange={set('orgName')} error={errs.orgName} />
      <Field label={t('org.contact')} value={f.contactPerson} onChange={set('contactPerson')} error={errs.contactPerson} />
      <Field label={t('org.phone')} value={f.phone} onChange={set('phone')} error={errs.phone} inputMode="tel" />
      <Field label={t('org.email')} type="email" value={f.email} onChange={set('email')} error={errs.email} autoComplete="username" />
      <Field label={t('org.address')} as="textarea" rows={2} value={f.address} onChange={set('address')} error={errs.address} />
      <Field label={t('org.license')} hint={t('org.license.hint')} value={f.license} onChange={set('license')} />
      <LogoField value={f.logo} onChange={(logo) => setF((prev) => ({ ...prev, logo }))} />
      <Field label={t('auth.password')} hint={t('auth.password.hint')} type="password" value={f.password} onChange={set('password')} error={errs.password} autoComplete="new-password" />
      <Button block loading={busy}>{t('org.submit')}</Button>
      <p style={{ marginTop: '1.2rem' }}>{t('auth.have')} <Link to="/login">{t('nav.login')}</Link></p>
    </form>
  );
}

export function Forgot() {
  const { t, msg } = useI18n();
  const toast = useToast();
  const nav = useNavigate();
  const [step, setStep] = useState(0);
  const [id, setId] = useState('');
  const [otp, setOtp] = useState('');
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [linkSent, setLinkSent] = useState(false);
  useEffect(() => setErr(''), [step]);
  const run = (fn) => async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    try { await fn(); } catch (ex) { setErr(ex.message); } finally { setBusy(false); }
  };
  if (linkSent) return (
    <div className="stack">
      <h1 style={{ fontSize: 'var(--step-3)' }}>{t('auth.forgot.h')}</h1>
      <p>If an account exists for {id}, a password reset link is on its way.</p>
      <Link to="/login">{t('auth.back')}</Link>
    </div>
  );
  if (step === 0) return (
    <form className="stack" onSubmit={run(async () => {
      if (await api.accountExists(id)) { await api.sendOtp(id); setStep(1); return; } // demo account
      if (!cloudEnabled || !isEmail(id.trim())) throw new Error(t('err.noaccount'));
      const { error } = await supabase.auth.resetPasswordForEmail(id.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      setLinkSent(true);
    })}>
      <h1 style={{ fontSize: 'var(--step-3)' }}>{t('auth.forgot.h')}</h1>
      <Field label={t('auth.contact')} value={id} onChange={(e) => setId(e.target.value)} error={err} />
      <Button block loading={busy} disabled={!id}>{t('auth.send')}</Button>
      <Link to="/login">{t('auth.back')}</Link>
    </form>
  );
  if (step === 1) return (
    <form className="stack" onSubmit={run(async () => { await api.verifyOtp(id, otp); setStep(2); })}>
      <h1 style={{ fontSize: 'var(--step-3)' }}>{t('auth.otp.h')}</h1>
      <OtpInput value={otp} onChange={setOtp} />
      {err && <p role="alert" style={{ color: 'var(--red)', fontWeight: 600 }}>{msg(err)}</p>}
      <p className="hint muted">{t('auth.otp.demo', { code: api.OTP_DEMO })}</p>
      <Button block loading={busy} disabled={otp.length < 6}>{t('auth.otp.cta')}</Button>
    </form>
  );
  return (
    <form onSubmit={run(async () => {
      if (pw.length < 8) throw new Error(t('err.password'));
      await api.resetPassword(id, pw); toast(t('auth.reset.done')); nav('/login');
    })}>
      <h1 style={{ fontSize: 'var(--step-3)' }}>{t('auth.reset.h')}</h1>
      <Field label={t('auth.password.new')} type="password" value={pw} onChange={(e) => setPw(e.target.value)} error={err} autoComplete="new-password" hint={t('auth.password.hint')} />
      <Button block loading={busy}>{t('auth.reset.cta')}</Button>
    </form>
  );
}