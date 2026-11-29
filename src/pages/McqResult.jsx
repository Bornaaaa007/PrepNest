import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import * as api from '../api';
import { Badge, Button, EmptyState, Loading } from '../components/ui';
import ReportModal from '../components/ReportModal';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';
import RichText from '../components/RichText';

const fmt = (sec) => `${Math.floor(sec / 60)}m ${sec % 60}s`;

export default function McqResult() {
  const { id } = useParams();
  const { t } = useI18n();
  const { user } = useAuth();
  const [r, setR] = useState(undefined);
  const [onlyWrong, setOnlyWrong] = useState(false);
  const [report, setReport] = useState(null);
  useEffect(() => { api.getResult(user.id, id).then(setR); }, [id, user.id]);

  if (r === undefined) return <Loading />;
  if (r === null) return <div className="page container"><EmptyState title={t('res.missing')} action={<Button to="/dashboard">{t('nav.dashboard')}</Button>} /></div>;

  const pct = Math.round((r.correct / r.total) * 100);
  const items = r.items.filter((i) => !onlyWrong || !i.correct);
  return (
    <div className="page container stack">
      <div className="panel lift row" style={{ gap: '2rem' }}>
        <div className="score-ring" style={{ '--pct': `${pct}%` }}><div><span>{r.score}<small>/ {r.total}</small></span></div></div>
        <div>
          <h1 style={{ fontSize: 'var(--step-3)' }}>{pct >= 70 ? t('res.great') : pct >= 40 ? t('res.ok') : t('res.low')}</h1>
          <div className="row">
            <Badge>{t('res.correct')}: {r.correct}</Badge><Badge tone="red">{t('res.wrong')}: {r.wrong}</Badge><Badge tone="amber">{t('res.skipped')}: {r.skipped}</Badge>
            <Badge>{t('res.time')}: {fmt(r.timeSec)}</Badge>
          </div>
          {r.negative && <p className="muted" style={{ marginTop: '.6rem' }}>{t('res.negnote')}</p>}
        </div>
      </div>

      <div className="row">
        <Button to="/practice/setup">{t('res.again')}</Button>
        <Button to="/practice/mistakes" variant="secondary">{t('nav.mistakes')}</Button>
        <Button to="/dashboard" variant="ghost">{t('nav.dashboard')}</Button>
      </div>

      <div className="row between">
        <h2 style={{ fontSize: 'var(--step-2)', margin: 0 }}>{t('res.review')}</h2>
        <label className="check"><input type="checkbox" checked={onlyWrong} onChange={(e) => setOnlyWrong(e.target.checked)} /><span>{t('res.onlywrong')}</span></label>
      </div>
      <div className="panel">
        {items.length === 0 && <p>{t('res.allright')}</p>}
        {items.map((i) => {
          const q = api.getQuestion(i.id);
          return (
            <div key={i.id} className="review-item">
              <div className="row"><Badge tone={i.correct ? '' : i.skipped ? 'amber' : 'red'}>{i.correct ? t('res.correct') : i.skipped ? t('res.skipped') : t('res.wrong')}</Badge><span className="muted">{q.subject}</span></div>
              <div className={`qtext ${q.lang}`} style={{ fontSize: '1.1rem', margin: '.4rem 0' }}><RichText>{q.text}</RichText></div>
              {!i.correct && !i.skipped && <p style={{ margin: 0 }}>{t('res.yours')}: <strong style={{ color: 'var(--red)' }}><RichText>{q.options[i.picked]}</RichText></strong></p>}
              <p style={{ margin: 0 }}>{t('res.right')}: <strong style={{ color: 'var(--green-700)' }}><RichText>{q.options[q.answer]}</RichText></strong></p>
              <div className="explain"><RichText>{q.explanation}</RichText></div>
              <Button size="small" variant="ghost" onClick={() => setReport(q.id)}>{t('report.h')}</Button>
            </div>
          );
        })}
      </div>
      {report && <ReportModal qid={report} onClose={() => setReport(null)} />}
    </div>
  );
}
