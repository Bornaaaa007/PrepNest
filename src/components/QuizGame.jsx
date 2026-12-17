import { useState } from 'react';
import { Button } from './ui';
import RichText from './RichText';
import { questions } from '../data/questions';
import { useI18n } from '../i18n';

const L = (en, bn) => ({ en, bn });
const first = questions.find((q) => q.id === 'q22');
const set = [first, ...questions.filter((q) => q !== first && q.lang === 'en' && q.difficulty === 'easy' && q.options?.length === 4).slice(0, 2)];

export default function QuizGame() {
  const { tr } = useI18n();
  const [at, setAt] = useState(0);
  const [picked, setPicked] = useState(null);
  const [score, setScore] = useState(0);
  const q = set[at];
  const done = picked !== null;
  const pick = (i) => { setPicked(i); if (i === q?.answer) setScore((s) => s + 1); };
  const next = () => { setAt(at + 1); setPicked(null); };
  const restart = () => { setAt(0); setPicked(null); setScore(0); };
  return (
    <section className="qz" id="try">
      <div className="qz-card">
        <h2>{tr(L('Can you score 3 out of 3?', '৩-এ ৩ পেতে পারবেন?'))}</h2>
        <div className="qz-bar" aria-hidden="true">{set.map((s, i) => <i key={s.id} className={i < at || (i === at && done) ? 'on' : ''} />)}</div>
        {q ? (
          <div key={q.id}>
            <span className="qz-tag">{q.subject}</span>
            <div className="qz-q"><RichText>{q.text}</RichText></div>
            <div className="qz-opts">
              {q.options.map((o, i) => (
                <button type="button" key={i} disabled={done} onClick={() => pick(i)} className={done && i === q.answer ? 'right' : done && i === picked ? 'wrong' : ''}>
                  <b>{done && i === q.answer ? '✓' : done && i === picked ? '✕' : 'ABCD'[i]}</b><span><RichText>{o}</RichText></span>
                </button>
              ))}
            </div>
            {done && (
              <div className="qz-after" role="status">
                <p><strong>{picked === q.answer ? tr(L('🎉 Correct!', '🎉 সঠিক!')) : tr(L('Not quite.', 'হয়নি।'))}</strong> <RichText>{q.explanation}</RichText></p>
                <button type="button" className="btn" onClick={next}>{at + 1 < set.length ? tr(L('Next question', 'পরের প্রশ্ন')) : tr(L('See my score', 'স্কোর দেখুন'))}</button>
              </div>
            )}
          </div>
        ) : (
          <div className="qz-end" role="status">
            <b>{score}/{set.length}</b>
            <p>{tr(L('Ready for more questions?', 'আরও প্রশ্নের জন্য প্রস্তুত?'))}</p>
            <Button to="/join">{tr(L('Keep practising', 'অনুশীলন চালিয়ে যান'))}</Button>
            <button type="button" className="qz-again" onClick={restart}>{tr(L('Try again', 'আবার চেষ্টা'))}</button>
          </div>
        )}
      </div>
    </section>
  );
}
