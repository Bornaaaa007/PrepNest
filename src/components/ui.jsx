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
      <svg width="28" height="28" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="7" fill="#0c3b2e" /><path d="M6 6v14h10v-8h6v14" fill="none" stroke="#f4f7f5" strokeWidth="3" strokeLinecap="square" /><circle cx="22" cy="26" r="2.5" fill="#e8a933" /></svg>
      PrepNest
    </Link>
  );
}

export function MazeArt() {
  const way = 'M50 50H150V110H110V170H170V230H230V110H290V230H230V290H290V310';
  const still = typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return (
    <svg className="maze" viewBox="0 0 360 360" role="img" aria-label="A maze with a glowing path leading to a door">
      <defs>
        <linearGradient id="mzBg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#176a52" /><stop offset="1" stopColor="#082a20" /></linearGradient>
        <radialGradient id="mzLight" cx=".28" cy=".18" r=".75"><stop offset="0" stopColor="#6fd3ab" stopOpacity=".32" /><stop offset="1" stopColor="#6fd3ab" stopOpacity="0" /></radialGradient>
        <linearGradient id="mzGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffdc82" /><stop offset="1" stopColor="#e8a933" /></linearGradient>
        <pattern id="mzDots" width="18" height="18" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.3" fill="#fff" opacity=".09" /></pattern>
        <filter id="mzBlur" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="5" /></filter>
      </defs>
      <rect width="360" height="360" rx="38" fill="url(#mzBg)" />
      <rect width="360" height="360" rx="38" fill="url(#mzDots)" />
      <rect width="360" height="360" rx="38" fill="url(#mzLight)" />
      <path className="wall" d="M20 20H340V340H20Z M20 80H120 M180 20V80 M240 80H340 M80 80V200 M80 140H180 M140 140V260 M20 200H80 M200 80V200 M200 200H280 M260 140V260 M260 260H340 M80 260H200 M200 260V340 M80 320H140 M140 320V340 M300 80V200" />
      <path className="way glow" d={way} />
      <path className="way" d={way} />
      <circle cx="50" cy="50" r="10" fill="#082a20" stroke="#6fd3ab" strokeWidth="3" />
      <circle cx="50" cy="50" r="3.500" fill="#6fd3ab" />
      <g className="door">
        <ellipse cx="290" cy="326" rx="34" ry="24" fill="#e8a933" opacity=".45" filter="url(#mzBlur)" />
        <path d="M272 342V322a18 18 0 0 1 36 0v20z" fill="url(#mzGold)" />
        <circle cx="290" cy="325" r="3.600" fill="#082a20" /><rect x="288.600" y="327" width="2.800" height="8" rx="1.400" fill="#082a20" />
      </g>
      {!still && (
        <g opacity="0">
          <set attributeName="opacity" to="1" begin="3.4s" fill="freeze" />
          <circle r="10" fill="#fff" stroke="#e8a933" strokeWidth="3.500" />
          <rect x="-6" y="-3.500" width="12" height="7" rx="3.500" fill="#082a20" />
          <circle cx="-2.200" cy="0" r="1.200" fill="#6fd3ab" /><circle cx="2.200" cy="0" r="1.200" fill="#6fd3ab" />
          <animateMotion path={way} begin="3.4s" dur="6s" repeatCount="indefinite" />
        </g>
      )}
    </svg>
  );
}
