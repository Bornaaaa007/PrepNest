// "Maze", the original VivaMaze interviewer mascot. Pure SVG + CSS, so it works offline and on low-end phones.
// state: idle | speaking | listening
export default function Mascot({ state = 'idle', size = 180 }) {
  return (
    <svg className={`mascot ${state}`} width={size} height={size} viewBox="0 0 200 200" role="img" aria-label={`Interviewer Maze, ${state}`}>
      <line x1="100" y1="22" x2="100" y2="42" stroke="#0c3b2e" strokeWidth="5" strokeLinecap="round" />
      <circle className="m-antenna" cx="100" cy="17" r="8" fill="#e0453a" />
      <rect x="30" y="42" width="140" height="128" rx="34" fill="#0c3b2e" />
      <rect x="44" y="58" width="112" height="82" rx="22" fill="#f3f6f4" />
      <path d="M58 70h26v10h-14v8h30" fill="none" stroke="#bfe0d1" strokeWidth="4" strokeLinecap="square" />
      <g className="m-eyes">
        <ellipse cx="78" cy="104" rx="9" ry="11" fill="#0c3b2e" />
        <ellipse cx="122" cy="104" rx="9" ry="11" fill="#0c3b2e" />
      </g>
      <path className="m-mouth" d="M82 126q18 12 36 0" fill="none" stroke="#e0453a" strokeWidth="5" strokeLinecap="round" />
      <rect x="62" y="150" width="76" height="8" rx="4" fill="#2f8f6f" />
      <rect x="14" y="88" width="14" height="40" rx="7" fill="#14604a" />
      <rect x="172" y="88" width="14" height="40" rx="7" fill="#14604a" />
    </svg>
  );
}
