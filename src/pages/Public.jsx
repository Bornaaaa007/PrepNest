import { useState } from 'react';
import { Button, Badge } from '../components/ui';
import SampleQuestion from '../components/SampleQuestion';
import { useI18n } from '../i18n';
import { questions } from '../data/questions';

export function Samples() {
  const { t } = useI18n();
  const [track, setTrack] = useState('bcs');
  const list = questions.filter((q) => q.tracks.includes(track)).slice(0, 6);
  return (
    <div className="page container">
      <h1>{t('samples.h1')}</h1>
      <p className="muted">{t('samples.sub')}</p>
      <div className="row" style={{ margin: '1rem 0 1.5rem' }}>
        {['bcs', 'bank', 'tech'].map((k) => (
          <button key={k} className={`btn small ${track === k ? '' : 'secondary'}`} onClick={() => setTrack(k)}>{t(`track.${k}`)}</button>
        ))}
      </div>
      <div className="grid two" style={{ alignItems: 'start' }}>
        {list.map((q) => <SampleQuestion key={`${track}-${q.id}`} q={q} />)}
      </div>
    </div>
  );
}

export function Legal({ kind }) {
  const { t } = useI18n();
  return (
    <div className="page narrow">
      <Badge tone="amber">{t('legal.draft')}</Badge>
      <h1 style={{ fontSize: 'var(--step-3)', marginTop: '.6rem' }}>{t(`legal.${kind}.h`)}</h1>
      <p>{t(`legal.${kind}.p1`)}</p>
      <p>{t(`legal.${kind}.p2`)}</p>
      <p>{t(`legal.${kind}.p3`)}</p>
    </div>
  );
}

export function NotFound() {
  const { t } = useI18n();
  return (
    <div className="page container">
      <div className="empty">
        <h2>{t('nf.h')}</h2>
        <p className="muted">{t('nf.p')}</p>
        <Button to="/">{t('nf.cta')}</Button>
      </div>
    </div>
  );
}
