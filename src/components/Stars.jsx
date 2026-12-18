import { useRef, useState } from 'react';

const STAR = 'M12 2.6l2.9 6.1 6.7.9-4.9 4.6 1.2 6.6L12 17.5l-5.9 3.3 1.2-6.6L2.4 9.6l6.7-.9z';

/** Read-only stars (supports fractions through a clipped overlay). */
export function Stars({ value, size = 18, label }) {
  const pct = Math.max(0, Math.min(5, value)) / 5 * 100;
  const row = (cls) => (
    <span className={`rv-row ${cls}`} aria-hidden="true">
      {[0, 1, 2, 3, 4].map((i) => <svg key={i} width={size} height={size} viewBox="0 0 24 24"><path d={STAR} /></svg>)}
    </span>
  );
  return (
    <span className="rv-stars" role="img" aria-label={label}>
      {row('off')}
      <span className="rv-fill" style={{ width: `${pct}%` }}>{row('on')}</span>
    </span>
  );
}

/** Interactive 1-5 rating: click, or use the arrow keys. */
export function StarInput({ value, onChange, label, starLabel, size = 40 }) {
  const ref = useRef(null);
  const [hover, setHover] = useState(0);
  const key = (e) => {
    const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = Math.min(5, Math.max(1, (value || 0) + step));
    onChange(next);
    ref.current?.querySelectorAll('button')[next - 1]?.focus();
  };
  return (
    <div className="rv-input" role="radiogroup" aria-label={label} ref={ref} onKeyDown={key} onMouseLeave={() => setHover(0)}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n} type="button" role="radio" aria-checked={value === n} aria-label={starLabel(n)}
          tabIndex={value === n || (!value && n === 1) ? 0 : -1}
          className={`rv-star ${n <= (hover || value || 0) ? 'on' : ''}`} onClick={() => onChange(n)} onMouseEnter={() => setHover(n)}
        >
          <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d={STAR} /></svg>
        </button>
      ))}
    </div>
  );
}
