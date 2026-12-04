// Shared UI kit. Import from '../components/ui'.
import { useEffect, useId, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useI18n } from '../i18n';

export function Button({ to, variant = 'primary', size, block, loading, children, className = '', ...rest }) {
  const cls = ['btn', variant !== 'primary' && variant, size, block && 'block', className].filter(Boolean).join(' ');
  if (to) return <Link to={to} className={cls} {...rest}>{children}</Link>;
  return (
    <button className={cls} disabled={loading || rest.disabled} {...rest}>
      {loading && <span className="spinner" aria-hidden="true" style={{ width: 16, height: 16 }} />}
      {children}
    </button>
  );
}

/** Labelled form control. as = 'input' | 'select' | 'textarea' */
export function Field({ label, error, hint, as = 'input', children, className = '', ...rest }) {
  const id = useId();
  const { msg } = useI18n();
  const Tag = as;
  return (
    <div className="field">
      {label && <label htmlFor={id}>{label}</label>}
      <Tag id={id} className={`${as} ${error ? 'invalid' : ''} ${className}`} aria-invalid={!!error} aria-describedby={error ? `${id}-e` : undefined} {...rest}>
        {children}
      </Tag>
      {hint && !error && <span className="hint">{hint}</span>}
      {error && <span id={`${id}-e`} className="err" role="alert">{msg(error)}</span>}
    </div>
  );
}

export function Modal({ title, children, actions, onClose }) {
  const ref = useRef();
  useEffect(() => {
    const prev = document.activeElement;
    ref.current?.focus();
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); prev?.focus?.(); };
  }, [onClose]);
  return (
    <div className="backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
        <h3>{title}</h3>
        {children}
        {actions && <div className="actions">{actions}</div>}
      </div>
    </div>
  );
}

export function Spinner() {
  const { t } = useI18n();
  return <span className="spinner" role="status" aria-label={t('p7.ui.loading')} />;
}
export const Loading = () => <div className="center-screen"><Spinner /></div>;
export const Badge = ({ tone, children }) => <span className={`badge ${tone || ''}`}>{children}</span>;
export const ProgressBar = ({ value, max, label }) => (
  <div className="progress" role="progressbar" aria-valuenow={value} aria-valuemax={max} aria-label={label}>
    <span style={{ width: `${Math.min(100, (value / max) * 100)}%` }} />
  </div>
);
export function EmptyState({ title, text, action }) {
  return (
    <div className="empty">
      <h3>{title}</h3>
      {text && <p className="muted">{text}</p>}
      {action}
    </div>
  );
}

/** Reusable 6-digit OTP input */
export function OtpInput({ value, onChange, length = 6 }) {
  const { t } = useI18n();
  const refs = useRef([]);
  const chars = value.padEnd(length, ' ').split('');
  const set = (i, c) => {
    const next = chars.map((x, j) => (j === i ? c : x)).join('').replace(/ /g, '');
    onChange(next.slice(0, length));
  };
  return (
    <div className="otp" role="group" aria-label={t('p7.ui.otp')}>
      {chars.map((c, i) => (
        <input key={i} ref={(el) => (refs.current[i] = el)} inputMode="numeric" maxLength={1} aria-label={t('p7.ui.digit', { n: i + 1 })}
          value={c.trim()} onChange={(e) => { const d = e.target.value.replace(/\D/g, ''); set(i, d); if (d && refs.current[i + 1]) refs.current[i + 1].focus(); }}
          onKeyDown={(e) => { if (e.key === 'Backspace' && !chars[i].trim() && refs.current[i - 1]) refs.current[i - 1].focus(); }}
          onPaste={(e) => { e.preventDefault(); onChange(e.clipboardData.getData('text').replace(/\D/g, '').slice(0, length)); }} />
      ))}
    </div>
  );
}

export function LangToggle() {
  const { t, lang, setLang } = useI18n();
  return (
    <button className="btn ghost small" onClick={() => setLang(lang === 'en' ? 'bn' : 'en')} aria-label={t('p7.ui.lang')}>
      {lang === 'en' ? 'বাংলা' : 'English'}
    </button>
  );
}

export function Logo({ to = '/' }) {
  const { t } = useI18n();
  return (
    <Link to={to} className="logo" aria-label={t('p7.ui.home')}>
      <svg width="28" height="28" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="7" fill="#0c3b2e" /><path d="M6 6v14h10v-8h6v14" fill="none" stroke="#f4f7f5" strokeWidth="3" strokeLinecap="square" /><circle cx="22" cy="26" r="2.5" fill="#e0453a" /></svg>
      PrepNest
    </Link>
  );
}

export function MazeArt() {
  return (
    <svg className="maze" viewBox="0 0 360 360" role="img" aria-label="A maze with a path leading to a door">
      <path className="wall" d="M20 20H340V340H20Z M20 80H120 M180 20V80 M240 80H340 M80 80V200 M80 140H180 M140 140V260 M20 200H80 M200 80V200 M200 200H280 M260 140V260 M260 260H340 M80 260H200 M200 260V340 M80 320H140 M140 320V340 M300 80V200" />
      <path className="way" d="M50 50H150V110H110V170H170V230H230V110H290V230H230V290H290V310" />
      <rect className="door" x="270" y="312" width="40" height="28" rx="3" />
    </svg>
  );
}
