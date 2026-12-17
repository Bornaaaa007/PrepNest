import { useEffect, useState } from 'react';
import Mascot from './Mascot';
import { useI18n } from '../i18n';

const L = (en, bn) => ({ en, bn });
// Corners of the red path in MazeArt's 360x360 space
const way = [[50, 50], [150, 50], [150, 110], [110, 110], [110, 170], [170, 170], [170, 230], [230, 230], [230, 110], [290, 110], [290, 230], [230, 230], [230, 290], [290, 290], [290, 310]];
const stops = [
  [0, '🎙️', L('Tech interview', 'টেক ইন্টারভিউ'), L('Hi! I’m Maze. Answer me out loud.', 'আমি মেজ! মুখে উত্তর দিন।')],
  [5, '🎓', L('Course viva', 'কোর্স ভাইভা'), L('Eight CSE courses to practise.', 'আটটি সিএসই কোর্স।')],
  [8, '✅', L('MCQ and written', 'এমসিকিউ ও লিখিত'), L('Pick an answer, or write your own.', 'বাছুন, অথবা নিজে লিখুন।')],
  [10, '💻', L('Code practice', 'কোড অনুশীলন'), L('Run your code here.', 'এখানেই কোড চালান।')],
  [14, '🏁', L('Your report', 'আপনার রিপোর্ট'), L('Know what to fix next.', 'এরপর কী ঠিক করবেন জানুন।')],
];
const pct = (v) => `${(v / 360) * 100}%`;
const d = `M${way.map((p) => p.join(' ')).join(' L')}`;

export default function MazeWalk() {
  const { tr } = useI18n();
  const [at, setAt] = useState(0);
  const stop = stops.reduce((found, s, n) => (s[0] <= at ? n : found), 0);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const pause = stops.some((s) => s[0] === at) ? 1700 : 280;
    const id = setTimeout(() => setAt((n) => (n + 1) % way.length), pause);
    return () => clearTimeout(id);
  }, [at]);
  const [x, y] = way[at];
  return (
    <div className="mw">
      <div className="mw-board">
        <svg viewBox="0 0 360 360" aria-hidden="true">
          <path className="mw-wall" d="M20 20H340V340H20Z M20 80H120 M180 20V80 M240 80H340 M80 80V200 M80 140H180 M140 140V260 M20 200H80 M200 80V200 M200 200H280 M260 140V260 M260 260H340 M80 260H200 M200 260V340 M80 320H140 M140 320V340 M300 80V200" />
          <path className="mw-way" d={d} />
          {stops.map(([v], n) => <circle key={v} className={n === stop ? 'mw-dot on' : 'mw-dot'} cx={way[v][0]} cy={way[v][1]} r="9" />)}
        </svg>
        <div className="mw-hero" style={{ left: pct(x), top: pct(y) }}><Mascot state="speaking" size={64} /></div>
      </div>
      <div className="mw-say" key={stop} aria-live="off"><span>{stops[stop][1]}</span><div><b>{tr(stops[stop][2])}</b><p>{tr(stops[stop][3])}</p></div></div>
      <div className="mw-steps">
        {stops.map(([v, icon, name], n) => <button type="button" key={v} aria-pressed={n === stop} aria-label={tr(name)} onClick={() => setAt(v)}>{icon}</button>)}
      </div>
    </div>
  );
}
