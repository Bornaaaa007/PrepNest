import { useState } from 'react';
import { useI18n } from '../i18n';
import RichText from './RichText';

/** Self-contained question card with instant feedback. Used on the landing and samples pages. */
export default function SampleQuestion({ q }) {
  const { t } = useI18n();
  const [picked, setPicked] = useState(null);
  const done = picked !== null;
  return (
    <div className="panel">
      <div className="row" style={{ marginBottom: '.6rem' }}>
        <span className="badge">{q.subject}</span><span className="badge amber">{q.difficulty}</span>
      </div>
      <div className={`qtext ${q.lang}`}><RichText>{q.text}</RichText></div>
      {q.options.map((o, i) => (
        <button key={i} disabled={done} onClick={() => setPicked(i)}
          className={`opt ${done && i === q.answer ? 'right' : ''} ${done && picked === i && i !== q.answer ? 'wrong' : ''}`}>
          <span className="key">{'ABCD'[i]}</span><span><RichText>{o}</RichText></span>
        </button>
      ))}
      {done && (
        <div className="explain" role="status">
          <strong>{picked === q.answer ? t('mcq.correct') : t('mcq.wrong')}</strong> <RichText>{q.explanation}</RichText>
        </div>
      )}
    </div>
  );
}
