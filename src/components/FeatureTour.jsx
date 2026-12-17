import { useEffect, useRef, useState } from 'react';
import Mascot from './Mascot';
import { useI18n } from '../i18n';

const L = (en, bn) => ({ en, bn });
const items = [
  ['speak', L('Speak your interview or viva', 'ইন্টারভিউ বা ভাইভা মুখে দিন'), L('Answer by voice or typing, like the real thing.', 'আসল পরীক্ষার মতো কণ্ঠে বা টাইপ করে উত্তর দিন।'), L('Start here!', 'এখান থেকে শুরু!')],
  ['report', L('See your weak topics', 'দুর্বল টপিক দেখুন'), L('Your viva report shows what to revise first.', 'আগে কী রিভাইজ করবেন, ভাইভা রিপোর্ট জানাবে।'), L('Then fix this.', 'তারপর এটা ঠিক করুন।')],
  ['pick', L('Pick: MCQ practice', 'এমসিকিউ অনুশীলন'), L('Practice or exam mode, with a mistake notebook.', 'অনুশীলন বা পরীক্ষা মোড, সাথে ভুলের খাতা।'), L('Quick rounds.', 'ঝটপট অনুশীলন।')],
  ['write', L('Write your answers', 'উত্তর লিখুন'), L('Compare with a reference answer.', 'নমুনা উত্তরের সাথে মিলিয়ে দেখুন।'), L('Explain it!', 'ব্যাখ্যা করুন!')],
  ['code', L('Run your code', 'কোড চালান'), L('Test cases right in the browser.', 'ব্রাউজারেই টেস্ট কেস।'), L('Test it.', 'পরীক্ষা করুন।')],
];
const art = {
  speak: <div className="v-wave">{[30, 55, 80, 45, 95, 60, 35, 75, 50, 90, 40, 65].map((h, i) => <i key={i} style={{ height: `${h}%`, animationDelay: `${i * 90}ms` }} />)}</div>,
  report: <div className="v-bars">{[['Normalization', 35, 'red'], ['Transactions', 60, 'amber'], ['SQL joins', 88, '']].map(([n, v, c]) => <div key={n}><span>{n}</span><b><i className={c} style={{ width: `${v}%` }} /></b></div>)}</div>,
  pick: <div className="v-lines"><span>A. Stack</span><span className="on">B. Queue ✓</span><span>C. Tree</span></div>,
  write: <div className="v-lines"><span>A primary key uniquely identifies a row<em>|</em></span></div>,
  code: <pre className="v-code">{'sum(2, 3)  // 5  ✓\nsum(-1, 1) // 0  ✓'}</pre>,
};

/** Maze hops from feature to feature and spotlights each one. */
export default function FeatureTour() {
  const { tr } = useI18n();
  const [on, setOn] = useState(0);
  const [paused, setPaused] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [held, setHeld] = useState(false);
  const [seen, setSeen] = useState(false);
  const [pos, setPos] = useState(null);
  const grid = useRef(null);
  const running = seen && !paused && !held;

  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { threshold: 0.25 });
    io.observe(grid.current);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!running) return undefined;
    const id = setTimeout(() => setOn((n) => (n + 1) % items.length), 4500);
    return () => clearTimeout(id);
  }, [on, running]);
  useEffect(() => {
    const place = () => {
      const card = grid.current.querySelectorAll('.ft-card')[on];
      setPos({ left: card.offsetLeft + card.offsetWidth - 68, top: card.offsetTop - 30 });
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(grid.current);
    return () => ro.disconnect();
  }, [on]);

  return (
    <section className="ft">
      <div className="container">
        <div className="ft-head">
          <h2>{tr(L('Everything you need to be ready', 'প্রস্তুতির জন্য যা দরকার'))}</h2>
          <button type="button" onClick={() => setPaused(!paused)}>{paused ? tr(L('Play tour', 'ট্যুর চালু')) : tr(L('Pause tour', 'ট্যুর থামান'))}</button>
        </div>
        <div className="ft-grid" ref={grid} onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)}>
          {items.map(([key, title, text], i) => (
            <button type="button" key={key} className={`ft-card ${key} ${on === i ? 'on' : ''}`} aria-pressed={on === i} onClick={() => setOn(i)} onFocus={() => setOn(i)} onMouseEnter={() => setOn(i)}>
              <strong>{tr(title)}</strong>
              <span className="ft-text">{tr(text)}</span>
              <div className="ft-art" aria-hidden="true">{art[key]}</div>
            </button>
          ))}
          {pos && (
            <div className="ft-maze" style={pos} aria-hidden="true">
              <em key={on}>{tr(items[on][3])}</em>
              <Mascot state="idle" size={60} />
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
