import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import * as api from '../api';
import { Badge, Button, Field, Modal } from '../components/ui';
import { topicsFor } from '../data/questions';
import { available, orgAllowance } from '../api/quota';
import { adjustedBy } from '../utils/mix';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';

export default function McqSetup() {
  const { t, msg } = useI18n();
  const { user, setUser } = useAuth();
  const nav = useNavigate();
  const track = user.prep.track;
  const topics = useMemo(() => topicsFor(track), [track]);
  const [params] = useSearchParams();
  const wanted = topics.find((x) => x.subject === params.get('subject'))?.subject; // from an analytics suggestion
  const [mode, setMode] = useState(wanted ? 'topic' : 'practice');
  const [count, setCount] = useState(10);
  const [subject, setSubject] = useState(wanted || topics[0]?.subject || '');
  const [lang, setLang] = useState('both');
  const [negative, setNegative] = useState(track === 'bcs');
  const [difficulty, setDifficulty] = useState('auto');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [paywall, setPaywall] = useState(available(user, 'mcq') <= 0);

  const matching = api.mcqPool({ track, mode, subject, lang, difficulty }).length;
  const adjusted = adjustedBy({ readiness: user.prep.readiness?.level, level: user.prep.level });

  const start = async () => {
    setBusy(true); setErr('');
    try {
      const { session, user: u } = await api.createMcqSession(user, { track, mode, count: Number(count), subject, negative, lang, difficulty });
      setUser(u);
      nav(`/practice/session/${session.id}`);
    } catch (e) { if (e.code === 'quota') setPaywall(true); else setErr(e.message); } finally { setBusy(false); }
  };

  return (
    <div className="page narrow stack">
      <h1 style={{ fontSize: 'var(--step-3)' }}>{t('setup.h')}</h1>
      <p className="muted">{t('setup.p', { n: available(user, 'mcq') })}</p>
      {orgAllowance(user)?.mcq > 0 && <p style={{ margin: 0 }}><Badge>{t('p6.pool.used', { org: user.org.name, n: orgAllowance(user).mcq })}</Badge></p>}

      <div className="choice-grid" role="radiogroup" aria-label={t('setup.mode')}>
        {['practice', 'exam', 'topic'].map((m) => (
          <button key={m} role="radio" aria-checked={mode === m} className={`choice ${mode === m ? 'selected' : ''}`} onClick={() => setMode(m)}>
            <h3>{t(`mode.${m}`)}</h3><p className="muted" style={{ margin: 0 }}>{t(`mode.${m}.p`)}</p>
          </button>
        ))}
      </div>

      <div className="panel">
        {mode === 'topic' && (
          <Field label={t('setup.topic')} as="select" value={subject} onChange={(e) => setSubject(e.target.value)}>
            {topics.map((x) => <option key={x.subject} value={x.subject}>{x.subject} ({x.count})</option>)}
          </Field>
        )}
        <Field label={t('setup.count')} as="select" value={count} onChange={(e) => setCount(e.target.value)} hint={matching < count ? t('p10.diff.only', { n: matching }) : mode === 'exam' ? t('setup.time', { m: count }) : undefined}>
          {[5, 10, 15, 20].map((n) => <option key={n} value={n}>{n}</option>)}
        </Field>
        <Field label={t('p10.diff')} as="select" value={difficulty} onChange={(e) => setDifficulty(e.target.value)} hint={difficulty === 'auto' && adjusted ? t(adjusted === 'level' ? `p12.diff.${user.prep.level}` : 'p10.diff.adjusted') : undefined}>
          {['auto', 'easy', 'medium', 'hard'].map((k) => <option key={k} value={k}>{t(`p10.diff.${k}`)}</option>)}
        </Field>
        <Field label={t('setup.lang')} as="select" value={lang} onChange={(e) => setLang(e.target.value)}>
          <option value="both">{t('setup.lang.both')}</option><option value="en">English</option><option value="bn">বাংলা</option>
        </Field>
        <label className="check"><input type="checkbox" checked={negative} onChange={(e) => setNegative(e.target.checked)} /><span>{t('setup.neg')}</span></label>
      </div>

      {err && <p role="alert" style={{ color: 'var(--red)', fontWeight: 600 }}>{msg(err)}</p>}
      <Button loading={busy} disabled={!matching} onClick={start}>{t('setup.start')}</Button>

      {paywall && (
        <Modal title={t('pay.h')} onClose={() => setPaywall(false)} actions={<><Button variant="secondary" onClick={() => nav('/practice/mistakes')}>{t('nav.mistakes')}</Button><Button to="/pricing">{t('nav.pricing')}</Button></>}>
          <p>{t('pay.p')}</p>
        </Modal>
      )}
    </div>
  );
}
