import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import DeviceCheck from '../components/DeviceCheck';
import { Badge, Button, Field } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';

const MAX_CV = 5 * 1024 * 1024;
const CV_TYPES = ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];

export default function InterviewSetup() {
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const nav = useNavigate();
  const [s, setS] = useState({ lang, subtitles: true, minutes: 15 });
  const [cv, setCv] = useState(null);
  const [cvErr, setCvErr] = useState('');
  const [dev, setDev] = useState({ ready: false, audioOnly: false });
  const [consent, setConsent] = useState(false);
  const onDev = useCallback((d) => setDev(d), []);

  const pickCv = (e) => {
    const f = e.target.files[0];
    setCvErr(''); setCv(null);
    if (!f) return;
    if (!CV_TYPES.includes(f.type)) { setCvErr(t('p2.cv.type')); return; }
    if (f.size > MAX_CV) { setCvErr(t('p2.cv.size')); return; }
    setCv(f);
  };

  if (user.quota.interview <= 0) return (
    <div className="page narrow"><div className="empty"><h2>{t('p2.int.out')}</h2><Button to="/pricing">{t('nav.pricing')}</Button></div></div>
  );

  const canStart = dev.ready && consent;
  return (
    <div className="page narrow stack">
      <h1 style={{ fontSize: 'var(--step-3)' }}>{t('p2.int.h')}</h1>
      <p className="muted">{t('p2.int.left', { n: user.quota.interview })}</p>

      <div className="panel">
        <h3>1. {t('p2.int.settings')}</h3>
        <Field label={t('p2.int.lang')} as="select" value={s.lang} onChange={(e) => setS({ ...s, lang: e.target.value })}><option value="en">English</option><option value="bn">বাংলা</option></Field>
        <Field label={t('p2.int.len')} as="select" value={s.minutes} onChange={(e) => setS({ ...s, minutes: Number(e.target.value) })}>{[10, 15, 20].map((m) => <option key={m} value={m}>{m} min</option>)}</Field>
        <label className="check"><input type="checkbox" checked={s.subtitles} onChange={(e) => setS({ ...s, subtitles: e.target.checked })} /><span>{t('p2.int.subs')}</span></label>
      </div>

      <div className="panel">
        <h3>2. {t('p2.cv')}</h3>
        <Field label={t('p2.cv.label')} type="file" accept=".pdf,.docx" onChange={pickCv} error={cvErr} hint={t('p2.cv.hint')} />
        {cv && <Badge>{cv.name}</Badge>}
        {/* TODO(Part 2): upload cv, call the parser, show the parsed fields for the user to confirm or edit */}
      </div>

      <div>
        <h3>3. {t('p2.dev')}</h3>
        <DeviceCheck onChange={onDev} />
      </div>

      <div className="panel">
        <h3>4. {t('p2.consent')}</h3>
        <label className="check"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /><span>{t('p2.consent.p')}</span></label>
      </div>

      <Button disabled={!canStart} onClick={() => nav('/interview/room', { state: { ...s, audioOnly: dev.audioOnly, cvName: cv?.name || null } })}>{t('p2.int.start')}</Button>
      {!canStart && <p className="muted" style={{ marginTop: '-.5rem' }}>{t('p2.int.needs')}</p>}
    </div>
  );
}