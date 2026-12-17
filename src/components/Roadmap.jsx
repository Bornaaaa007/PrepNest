import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useI18n } from '../i18n';
import { ArtDefs, Guide, Mic, Clipboard, Flask, Code, Chart, Institution, Trophy } from './RoadmapArt';
import '../styles/home.css';

const L = (en, bn) => ({ en, bn });

// One entry per step of the learner's journey. `to` is where the card's arrow goes.
const steps = [
  { to: '/interview/setup', art: Mic, title: L('AI Mock Interview', 'এআই মক ইন্টারভিউ'), text: L('Practice with an AI interviewer and get instant feedback.', 'এআই ইন্টারভিউয়ারের সাথে অনুশীলন করুন, সাথে সাথে ফিডব্যাক পান।') },
  { to: '/practice/setup', art: Clipboard, title: L('MCQ Practice', 'এমসিকিউ প্র্যাকটিস'), text: L('Test your knowledge with focused quizzes.', 'ফোকাসড কুইজে নিজের জ্ঞান যাচাই করুন।') },
  { to: '/interview/setup', art: Flask, title: L('Lab Viva', 'ল্যাব ভাইভা'), text: L('Prepare for practical exams with confidence.', 'আত্মবিশ্বাসের সাথে ব্যবহারিক পরীক্ষার প্রস্তুতি নিন।') },
  { to: '/code', art: Code, title: L('Coding Practice', 'কোডিং প্র্যাকটিস'), text: L('Solve coding problems and sharpen your skills.', 'কোডিং সমস্যা সমাধান করে দক্ষতা শানিয়ে নিন।') },
  { to: '/analytics', art: Chart, title: L('AI Analysis & Reports', 'এআই বিশ্লেষণ ও রিপোর্ট'), text: L('Understand your performance with detailed insights.', 'বিস্তারিত বিশ্লেষণে আপনার পারফরম্যান্স বুঝুন।') },
  { to: '/signup/organization', art: Institution, title: L('Organization Assessment', 'প্রতিষ্ঠানের মূল্যায়ন'), text: L('Assess your skills with custom question sets.', 'কাস্টম প্রশ্নসেটে নিজের দক্ষতা যাচাই করুন।') },
];

// Geometry of the zig-zag path (desktop). x is a percentage of the box width, y is in px.
const ROW = 148;
const CARD_H = 178;
const NODE_X = [46, 54];
const nodes = steps.map((_, i) => ({ x: NODE_X[i % 2], y: i * ROW + CARD_H / 2 }));
const BOX_H = (steps.length - 1) * ROW + CARD_H;
const trail = [{ x: 50, y: -34 }, ...nodes];

export default function Roadmap() {
  const { tr } = useI18n();
  const box = useRef(null);
  const walker = useRef(null);
  const done = useRef(null);

  // The guide robot hops from stop to stop. Scrolling picks which stop is "current"; the robot walks there along the
  // dashed path one stop at a time, and the card lights up only once the robot has arrived. Cards never hide.
  const [at, setAt] = useState(-2);      // stop the robot is standing at (-2 while it is walking)
  const [upto, setUpto] = useState(-1);  // furthest stop the robot has reached on the current trip
  useEffect(() => {
    const el = box.current;
    const w = walker.current;
    if (!el || !w) return undefined;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ms = reduce ? 0 : 850;
    let pos = -1; let target = -1; let busy = false; let timer = 0; let raf = 0; let dir = 1;
    const isMobile = () => window.matchMedia('(max-width: 700px)').matches;
    const geo = (i) => {
      if (isMobile()) {
        const c = el.querySelectorAll('.jr-card')[i];
        return { x: '9px', px: 9, y: i < 0 || !c ? 14 : c.offsetTop + c.offsetHeight / 2 };
      }
      const n = i < 0 ? trail[0] : nodes[i];
      return { x: `${n.x}%`, px: n.x, y: n.y };
    };
    const place = (i) => {
      const g = geo(i);
      w.style.left = g.x;
      w.style.top = `${g.y}px`;
      el.style.setProperty('--jr-y', `${g.y}px`);
      if (done.current) done.current.style.clipPath = `inset(0 0 ${Math.max(0, BOX_H - g.y)}px 0)`;
      return g;
    };
    const run = () => {
      if (busy) return;
      if (pos === target) { setAt(pos); setUpto(pos); return; }
      const next = pos + Math.sign(target - pos);
      const from = geo(pos); const to = geo(next);
      if (!isMobile()) {
        const d = to.px >= from.px ? 1 : -1;
        if (d !== dir) { dir = d; w.firstChild.style.transform = `scaleX(${d})`; }
      }
      busy = true;
      setAt(-2);
      w.classList.add('moving');
      place(next);
      timer = window.setTimeout(() => {
        pos = next; busy = false;
        w.classList.remove('moving');
        setAt(pos);
        setUpto(pos);
        run();
      }, ms);
    };
    const pick = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const ys = [...Array(steps.length).keys()].map((i) => geo(i).y);
      const y = window.innerHeight * 0.55 - r.top;
      let t = -1;
      if (y >= ys[0] - ROW * 0.45) { let best = 1e9; ys.forEach((v, i) => { if (Math.abs(v - y) < best) { best = Math.abs(v - y); t = i; } }); }
      target = t;
      run();
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(pick); };
    place(-1);
    pick();
    window.addEventListener('scroll', kick, { passive: true });
    window.addEventListener('resize', kick);
    return () => { window.removeEventListener('scroll', kick); window.removeEventListener('resize', kick); window.clearTimeout(timer); if (raf) cancelAnimationFrame(raf); };
  }, []);

  return (
    <section className="jr" aria-labelledby="jr-title">
      <ArtDefs />
      <span className="jr-dots a" aria-hidden="true" /><span className="jr-dots b" aria-hidden="true" /><span className="jr-dots c" aria-hidden="true" />
      <div className="jr-wrap">
        <header className="jr-head">
          <span className="jr-pill">
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.9 6.1 6.6.9-4.8 4.6 1.2 6.6L12 17l-5.9 3.200 1.200-6.600L2.500 9l6.600-.9z" fill="url(#jrGold)" /></svg>
            {tr(L('Your Complete Preparation Partner', 'আপনার সম্পূর্ণ প্রস্তুতির সঙ্গী'))}
          </span>
          <h2 id="jr-title">{tr(L('Your ', 'আপনার '))}<em>{tr(L('Preparation', 'প্রস্তুতির'))}</em>{tr(L(' Journey', ' যাত্রা'))}</h2>
          <p className="jr-sub">{tr(L('A step-by-step roadmap to help you prepare, practice and excel.', 'প্রস্তুতি নিতে, অনুশীলন করতে ও এগিয়ে যেতে ধাপে ধাপে একটি রোডম্যাপ।'))}</p>
          <i className="jr-bar" aria-hidden="true" />
        </header>

        <ol className="jr-box" ref={box} style={{ '--jr-row': `${ROW}px`, '--jr-h': `${CARD_H}px`, '--jr-box': `${BOX_H}px` }}>
          <svg className="jr-trail" viewBox={`0 -34 100 ${BOX_H + 34}`} preserveAspectRatio="none" style={{ height: BOX_H + 34 }} aria-hidden="true">
            {trail.slice(1).map((p, i) => <line key={i} x1={trail[i].x} y1={trail[i].y} x2={p.x} y2={p.y} vectorEffect="non-scaling-stroke" />)}
          </svg>
          <svg className="jr-trail done" ref={done} viewBox={`0 -34 100 ${BOX_H + 34}`} preserveAspectRatio="none" style={{ height: BOX_H + 34 }} aria-hidden="true">
            {trail.slice(1).map((p, i) => <line key={i} x1={trail[i].x} y1={trail[i].y} x2={p.x} y2={p.y} vectorEffect="non-scaling-stroke" />)}
          </svg>
          {nodes.map((n, i) => <span key={i} className={`jr-node ${i <= upto ? 'lit' : ''}`} style={{ left: `${n.x}%`, top: n.y }} aria-hidden="true"><i /></span>)}
          {steps.map(({ to, art: Art, title, text }, i) => (
            <li key={i} className={`jr-card ${i % 2 ? 'r' : 'l'} ${i <= upto ? 'passed' : ''} ${i === at ? 'on' : ''}`} style={{ gridRow: `${i + 1} / span 2` }}>
              <div className="jr-copy">
                <span className="jr-num">{String(i + 1).padStart(2, '0')}</span>
                <h3>{tr(title)}</h3>
                <p>{tr(text)}</p>
                <Link to={to} className="jr-go" aria-label={`${tr(title)}: ${tr(L('open', 'খুলুন'))}`}>
                  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.600" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </Link>
              </div>
              <div className="jr-art"><Art /></div>
            </li>
          ))}
          <div className="jr-walker" ref={walker} aria-hidden="true"><div className="jr-walker-in"><Guide /></div></div>
        </ol>

        <aside className="jr-cta">
          <div className="jr-trophy"><Trophy /></div>
          <div className="jr-cta-text">
            <h3>{tr(L('Start Free. Build Your Confidence.', 'বিনামূল্যে শুরু করুন। আত্মবিশ্বাস গড়ুন।'))}</h3>
            <p>{tr(L('Join thousands of students on PrepNest and take your preparation to the next level.', 'হাজারো শিক্ষার্থীর সাথে প্রিপনেস্টে যোগ দিন, প্রস্তুতিকে নিয়ে যান পরের ধাপে।'))}</p>
          </div>
          <Link to="/join" className="btn jr-cta-btn">
            {tr(L('Create Free Account', 'বিনামূল্যে অ্যাকাউন্ট খুলুন'))}
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.600" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </Link>
        </aside>
      </div>
    </section>
  );
}
