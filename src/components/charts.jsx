// Tiny dependency-free SVG charts.
import { ProgressBar } from './ui';

/** series: [{ name, color, points: [{ label, y }] }]. Points are drawn in order along x. */
export function LineChart({ series, yMax = 100, yMin = 0, height = 180, label }) {
  const W = 560; const H = height; const pad = { l: 34, r: 12, t: 12, b: 24 };
  const n = Math.max(...series.map((s) => s.points.length), 1);
  const x = (i) => pad.l + (n === 1 ? (W - pad.l - pad.r) / 2 : (i / (n - 1)) * (W - pad.l - pad.r));
  const y = (v) => pad.t + (1 - (v - yMin) / (yMax - yMin)) * (H - pad.t - pad.b);
  const ticks = [yMin, (yMin + yMax) / 2, yMax];
  const colors = ['#14604a', '#d93a2f', '#b87800', '#2f8f6f'];
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={label} style={{ display: 'block', maxHeight: H }}>
        {ticks.map((tk) => (
          <g key={tk}>
            <line x1={pad.l} x2={W - pad.r} y1={y(tk)} y2={y(tk)} stroke="#cfdad4" strokeWidth="1" />
            <text x={pad.l - 6} y={y(tk) + 4} fontSize="11" textAnchor="end" fill="#4a5a53">{tk}</text>
          </g>
        ))}
        {series.map((s, si) => {
          const c = s.color || colors[si % colors.length];
          const pts = s.points.map((p, i) => `${x(i)},${y(p.y)}`).join(' ');
          return (
            <g key={s.name}>
              {s.points.length > 1 && <polyline points={pts} fill="none" stroke={c} strokeWidth="2.5" />}
              {s.points.map((p, i) => <circle key={i} cx={x(i)} cy={y(p.y)} r="4" fill={c}><title>{`${s.name}: ${p.y} (${p.label})`}</title></circle>)}
            </g>
          );
        })}
        {series[0]?.points.map((p, i) => (n <= 8 || i % Math.ceil(n / 8) === 0) && <text key={i} x={x(i)} y={H - 6} fontSize="10" textAnchor="middle" fill="#4a5a53">{p.label}</text>)}
      </svg>
      {series.length > 1 && (
        <div className="row" style={{ gap: '1rem', fontSize: '.85rem' }}>
          {series.map((s, si) => <span key={s.name}><span style={{ display: 'inline-block', width: 10, height: 10, background: s.color || colors[si % colors.length], marginInlineEnd: 6 }} />{s.name}</span>)}
        </div>
      )}
    </div>
  );
}

/** rows: [{ label, value (0-100), sub }] */
export function BarList({ rows, goodAt = 70, weakAt = 50 }) {
  return (
    <div className="stack" style={{ gap: '.7rem' }}>
      {rows.map((r) => (
        <div key={r.label}>
          <div className="row between"><span>{r.label}</span><b style={{ color: r.value >= goodAt ? 'var(--green-700)' : r.value < weakAt ? 'var(--red)' : 'var(--amber)' }}>{r.value}%</b></div>
          <ProgressBar value={r.value} max={100} label={r.label} />
          {r.sub && <div className="muted" style={{ fontSize: '.8rem' }}>{r.sub}</div>}
        </div>
      ))}
    </div>
  );
}
