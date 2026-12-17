import { useEffect, useState } from 'react';
import Mascot from './Mascot';
import { useI18n } from '../i18n';

/** Maze floats beside the page and explains the section in view. */
export default function MazeGuide() {
  const { lang, tr } = useI18n();
  const [step, setStep] = useState({ i: 0, text: '' });
  const [open, setOpen] = useState(true);
  useEffect(() => {
    const els = [...document.querySelectorAll('[data-guide]')];
    const io = new IntersectionObserver((list) => list.forEach((e) => {
      if (e.isIntersecting) setStep({ i: els.indexOf(e.target), text: e.target.dataset.guide });
    }), { rootMargin: '-45% 0px -45% 0px' });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [lang]);
  if (!open || !step.text) return null;
  return (
    <aside className={`guide ${step.i % 2 ? 'left' : ''}`}>
      <p key={step.text}>{step.text}</p>
      <Mascot state="idle" size={72} />
      <button type="button" onClick={() => setOpen(false)} aria-label={tr({ en: 'Hide guide', bn: 'গাইড লুকান' })}>×</button>
    </aside>
  );
}
