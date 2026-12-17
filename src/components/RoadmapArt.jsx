// Illustrations for the home-page journey. Pure SVG, PrepNest green + gold only (no red anywhere).
// Gradients are defined once in <ArtDefs /> and reused by id, so mount it once next to the art.
export function ArtDefs() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="jrG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#3aa583" /><stop offset="1" stopColor="#0f5a44" /></linearGradient>
        <linearGradient id="jrGd" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#14604a" /><stop offset="1" stopColor="#082a20" /></linearGradient>
        <linearGradient id="jrGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f7cf6a" /><stop offset="1" stopColor="#dc9a1f" /></linearGradient>
        <linearGradient id="jrFlag" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#2f8f6f" /><stop offset="1" stopColor="#0c3b2e" /></linearGradient>
      </defs>
    </svg>
  );
}

const S = { width: '100%', height: '100%' };

export const Mic = () => (
  <svg viewBox="0 0 120 120" style={S} aria-hidden="true">
    <rect x="42" y="12" width="36" height="62" rx="18" fill="url(#jrG)" />
    <rect x="50" y="20" width="5" height="40" rx="2.5" fill="#fff" opacity=".28" />
    {[30, 40, 50, 60].map((y) => <path key={y} d={`M52 ${y}h16`} stroke="#fff" strokeOpacity=".4" strokeWidth="3" strokeLinecap="round" />)}
    <path d="M30 56v6a30 30 0 0 0 60 0v-6" fill="none" stroke="#14604a" strokeWidth="6" strokeLinecap="round" />
    <path d="M60 92v14" stroke="#14604a" strokeWidth="6" strokeLinecap="round" />
    <rect x="42" y="104" width="36" height="9" rx="4.5" fill="#0c3b2e" />
    <path d="M96 22l2.6 6.4 6.4 2.6-6.4 2.6L96 40l-2.6-6.4L87 31l6.4-2.6z" fill="url(#jrGold)" />
    <circle cx="105" cy="14" r="2.5" fill="#6fd3ab" />
  </svg>
);

export const Clipboard = () => (
  <svg viewBox="0 0 120 120" style={S} aria-hidden="true">
    <rect x="24" y="16" width="72" height="92" rx="11" fill="url(#jrGd)" />
    <rect x="32" y="28" width="56" height="72" rx="6" fill="#fff" />
    <rect x="43" y="9" width="34" height="16" rx="6" fill="url(#jrG)" stroke="#fff" strokeWidth="3" />
    {[44, 62, 80].map((y) => (
      <g key={y}>
        <circle cx="44" cy={y + 2} r="7" fill="#dcefe6" />
        <path d={`M40 ${y + 2}l3.2 3.4 6-7`} fill="none" stroke="#14604a" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="56" y={y - 3} width="26" height="5" rx="2.5" fill="#2f8f6f" />
        <rect x="56" y={y + 5} width="17" height="4" rx="2" fill="#bfe0d1" />
      </g>
    ))}
  </svg>
);

export const Flask = () => (
  <svg viewBox="0 0 120 120" style={S} aria-hidden="true">
    <path d="M48 14h24v24l24 42q9 17-8 24H32q-17-7-8-24l24-42z" fill="#eaf6f0" stroke="#14604a" strokeWidth="4" strokeLinejoin="round" />
    <path d="M30 82q30-10 60 0l4 9q5 13-9 13H35q-14 0-9-13z" fill="url(#jrG)" />
    <rect x="42" y="10" width="36" height="8" rx="4" fill="#14604a" />
    <circle cx="52" cy="92" r="3.5" fill="#fff" opacity=".6" />
    <circle cx="68" cy="88" r="2.5" fill="#fff" opacity=".6" />
    <circle cx="88" cy="22" r="4" fill="#e8a933" /><circle cx="100" cy="12" r="3" fill="#6fd3ab" /><circle cx="76" cy="8" r="2.6" fill="#e8a933" />
  </svg>
);

export const Code = () => (
  <svg viewBox="0 0 120 120" style={S} aria-hidden="true">
    <rect x="8" y="20" width="104" height="80" rx="11" fill="url(#jrGd)" />
    <circle cx="21" cy="33" r="3.2" fill="#6fd3ab" /><circle cx="31" cy="33" r="3.2" fill="#e8a933" /><circle cx="41" cy="33" r="3.2" fill="#bfe0d1" />
    <path d="M44 58l-13 12 13 12M76 58l13 12-13 12M65 53l-10 34" fill="none" stroke="#fff" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="98" cy="88" r="15" fill="#6fd3ab" stroke="#fff" strokeWidth="3" />
    <path d="M93 80l14 8-14 8z" fill="#0c3b2e" />
  </svg>
);

export const Chart = () => (
  <svg viewBox="0 0 120 120" style={S} aria-hidden="true">
    <rect x="12" y="104" width="98" height="5" rx="2.5" fill="#bfe0d1" />
    {[[20, 78], [42, 62], [64, 48], [86, 32]].map(([x, y], i) => <rect key={x} x={x} y={y} width="15" height={104 - y} rx="3.5" fill={i % 2 ? 'url(#jrG)' : '#14604a'} />)}
    <path d="M16 58l24-17 17 8 40-34" fill="none" stroke="#e8a933" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M82 16h16v16" fill="none" stroke="#e8a933" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const Institution = () => (
  <svg viewBox="0 0 120 120" style={S} aria-hidden="true">
    <path d="M60 12l44 24H16z" fill="url(#jrG)" />
    <circle cx="60" cy="28" r="4.5" fill="#fff" />
    <rect x="20" y="39" width="80" height="7" rx="3" fill="#0c3b2e" />
    {[27, 46, 65, 84].map((x) => <rect key={x} x={x} y="49" width="10" height="38" rx="3" fill="#e6f3ec" stroke="#bfe0d1" strokeWidth="1.5" />)}
    <rect x="16" y="88" width="88" height="8" rx="3" fill="#14604a" />
    <rect x="10" y="96" width="100" height="8" rx="3" fill="#0c3b2e" />
    <circle cx="98" cy="84" r="6" fill="#e8a933" />
    <path d="M87 112q0-16 11-16t11 16z" fill="#2f8f6f" stroke="#fff" strokeWidth="2" />
  </svg>
);

export const Trophy = () => (
  <svg viewBox="0 0 96 96" style={S} aria-hidden="true">
    <path d="M28 18H15q0 20 16 23M68 18h13q0 20-16 23" fill="none" stroke="#dc9a1f" strokeWidth="5" strokeLinecap="round" />
    <path d="M26 10h44v28a22 22 0 0 1-44 0z" fill="url(#jrGold)" />
    <path d="M34 14v24a14 14 0 0 0 7 12" fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth="4" strokeLinecap="round" />
    <path d="M48 20l3.6 7.4 8 1.1-5.8 5.6 1.4 8L48 38.200 40.800 42.100l1.400-8-5.800-5.600 8-1.100z" fill="#fff" />
    <rect x="42" y="60" width="12" height="14" fill="#dc9a1f" />
    <rect x="30" y="72" width="36" height="10" rx="4" fill="url(#jrGold)" />
    <rect x="24" y="82" width="48" height="8" rx="4" fill="#0c3b2e" />
  </svg>
);

/** Maze the robot: graduation cap, a flag, ready to lead the way. */
export const Guide = () => (
  <svg viewBox="0 0 220 190" style={S} role="img" aria-label="PrepNest guide robot holding a flag">
    <ellipse cx="112" cy="176" rx="58" ry="9" fill="#2f8f6f" opacity=".22" />
    <ellipse cx="112" cy="174" rx="40" ry="6" fill="#bfe0d1" />
    <path d="M10 56l-14-5M14 44l-10-9M22 36l-4-12" fill="none" stroke="#e8a933" strokeWidth="4" strokeLinecap="round" transform="translate(54 6)" />
    {/* pole + flag */}
    <path d="M158 20L147 142" stroke="#0c3b2e" strokeWidth="4.5" strokeLinecap="round" />
    <path d="M159 22q22-9 40 3l-5 32q-18-10-41-2z" fill="url(#jrFlag)" />
    <path d="M168 40l11-6 11 6-11 6zM172 44v6q7 4 14 0v-6" fill="#fff" />
    {/* backpack, legs, body */}
    <rect x="70" y="102" width="20" height="42" rx="9" fill="#14604a" />
    <rect x="96" y="140" width="14" height="26" rx="7" fill="#fff" stroke="#bfe0d1" strokeWidth="2" />
    <rect x="118" y="140" width="14" height="26" rx="7" fill="#fff" stroke="#bfe0d1" strokeWidth="2" />
    <ellipse cx="102" cy="168" rx="13" ry="6.500" fill="#0c3b2e" /><ellipse cx="126" cy="168" rx="13" ry="6.500" fill="#0c3b2e" />
    <rect x="84" y="96" width="56" height="52" rx="22" fill="#fff" stroke="#bfe0d1" strokeWidth="2.500" />
    <rect x="98" y="112" width="28" height="8" rx="4" fill="#dcefe6" />
    <circle cx="112" cy="132" r="4" fill="#e8a933" />
    {/* arms */}
    <path d="M86 112l-12 16" stroke="#bfe0d1" strokeWidth="14" strokeLinecap="round" /><path d="M86 112l-12 16" stroke="#fff" strokeWidth="10" strokeLinecap="round" />
    <path d="M136 112l13-14" stroke="#bfe0d1" strokeWidth="14" strokeLinecap="round" /><path d="M136 112l13-14" stroke="#fff" strokeWidth="10" strokeLinecap="round" />
    {/* head */}
    <rect x="64" y="54" width="11" height="26" rx="5.500" fill="#2f8f6f" /><rect x="149" y="54" width="11" height="26" rx="5.500" fill="#2f8f6f" />
    <ellipse cx="112" cy="68" rx="42" ry="34" fill="#fff" stroke="#bfe0d1" strokeWidth="2.500" />
    <rect x="82" y="50" width="60" height="38" rx="18" fill="#082a20" />
    <path d="M95 66q6-9 12 0M117 66q6-9 12 0" fill="none" stroke="#6fd3ab" strokeWidth="4.500" strokeLinecap="round" />
    <path d="M104 76q8 7 16 0" fill="none" stroke="#6fd3ab" strokeWidth="3.800" strokeLinecap="round" />
    {/* graduation cap */}
    <path d="M88 40v11q24 12 48 0V40z" fill="#14604a" />
    <path d="M70 36l42-17 42 17-42 17z" fill="#0c3b2e" />
    <path d="M112 36l36 3v16" fill="none" stroke="#e8a933" strokeWidth="3" strokeLinecap="round" />
    <circle cx="148" cy="58" r="4" fill="#e8a933" />
  </svg>
);
