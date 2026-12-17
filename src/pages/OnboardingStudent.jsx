import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Field } from '../components/ui';
import { earnCoins, COIN_RULES } from '../api/part3';
import { listCourses, vivaAvailable } from '../api/viva';
import { majors } from '../data/catalog';
import { degreeLevels, emptyEducation } from '../data/profile';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';

// Student onboarding: studies, optional courses, then pick a practice type. No work experience, target role or level check.
const STEPS = ['education', 'courses', 'type'];

export default function OnboardingStudent() {
  const { t, tr } = useI18n();
  const { user, update, setUser } = useAuth();
  const nav = useNavigate();
  const old = user.prep || {};
  const [step, setStep] = useState(0);
  const [edu, setEdu] = useState(old.education?.[0] || emptyEducation());
  const [picked, setPicked] = useState(old.courses || []);
  const [courses, setCourses] = useState(null); // null = loading, [] = none
  const [courseErr, setCourseErr] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const serverOn = vivaAvailable();

  useEffect(() => {
    if (step !== 1 || courses || !serverOn) return;
    setCourseErr(false);
    listCourses().then(setCourses).catch(() => setCourseErr(true));
  }, [step, courses, serverOn]);

  const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const next = () => {
    setErr('');
    if (step === 0 && !(edu.degree && edu.field)) return setErr(t('p22.edu.err'));
    setStep(step + 1);
  };

  // The older job fields stay filled with neutral values so pages that still read them (readiness, backend session) keep working.
  const buildPrep = () => ({
    kind: 'student', track: 'tech', employer: 'tech', designation: 'tech-swe', major: edu.field,
    education: [edu], courses: picked, skills: [], extraSkills: [], github: '',
    experience: { fresher: true, years: 0, items: [] },
  });

  const finish = async (type) => {
    setBusy(true);
    try {
      const u = await update({ prep: buildPrep() });
      setUser(await earnCoins(u, 'profile', COIN_RULES.profile, 'Profile setup completed', 'profile'));
      nav(type === 'viva' ? '/interview/setup' : '/practice/setup');
    } finally { setBusy(false); }
  };

  return (
    <div className="page narrow">
      <div className="stepper" aria-label={`${step + 1} / ${STEPS.length}`}>
        {STEPS.map((s, i) => <span key={s} className={i < step ? 'done' : i === step ? 'now' : ''} />)}
      </div>

      {step === 0 && (
        <div className="stack">
          <h1 style={{ fontSize: 'var(--step-3)' }}>{t('p22.edu.h')}</h1>
          <p className="muted">{t('p22.edu.p')}</p>
          <div className="panel">
            <div className="grid two">
              <Field label={t('p22.edu.degree')} as="select" value={edu.degree} onChange={(e) => setEdu({ ...edu, degree: e.target.value })}>
                <option value="">{t('p22.select')}</option>
                {degreeLevels.map((d) => <option key={d.id} value={d.id}>{t(d.key)}</option>)}
              </Field>
              <Field label={t('p22.edu.field')} as="select" value={edu.field} onChange={(e) => setEdu({ ...edu, field: e.target.value })}>
                <option value="">{t('p22.select')}</option>
                {majors.filter((m) => m.active !== false).map((m) => <option key={m.id} value={m.id}>{tr(m)}</option>)}
              </Field>
              <Field label={t('p22.edu.inst')} value={edu.institution} onChange={(e) => setEdu({ ...edu, institution: e.target.value })} autoComplete="organization" />
              <Field label={t('p22.edu.year')} type="number" min="1990" max="2040" value={edu.year} onChange={(e) => setEdu({ ...edu, year: e.target.value })} />
            </div>
          </div>
        </div>
      )}

      {step === 1 && (
        <div className="stack">
          <h1 style={{ fontSize: 'var(--step-3)' }}>{t('p22.courses.h')}</h1>
          <p className="muted">{t('p22.courses.p')}</p>
          {!serverOn && <p className="panel rule" role="status">{t('p22.courses.off')}</p>}
          {serverOn && courseErr && <p className="panel rule" role="alert">{t('p22.courses.err')}</p>}
          {serverOn && !courseErr && !courses && <p className="muted" role="status"><span className="spinner" aria-hidden="true" /> {t('p22.courses.loading')}</p>}
          {courses && (
            <>
              <div className="chips" role="group" aria-label={t('p22.courses.h')}>
                {courses.map((c) => (
                  <button key={c.id} type="button" aria-pressed={picked.includes(c.id)} className={`choice ${picked.includes(c.id) ? 'selected' : ''}`}
                    style={{ padding: '.5rem 1rem', borderRadius: 99 }} onClick={() => toggle(c.id)}>
                    {c.name} <span className="muted">· {t('p22.courses.q', { n: c.question_count })}</span>
                  </button>
                ))}
              </div>
              <p className="muted" style={{ margin: 0 }}>{t('p22.courses.n', { n: picked.length })}</p>
            </>
          )}
        </div>
      )}

      {step === 2 && (
        <div className="stack">
          <h1 style={{ fontSize: 'var(--step-3)' }}>{t('p22.type.h')}</h1>
          <p className="muted">{t('p22.type.p')}</p>
          <div className="choice-grid">
            <button className="choice" disabled={busy} onClick={() => finish('viva')}><h3>{t('p22.type.viva')}</h3><p className="muted" style={{ margin: 0 }}>{t('p22.type.viva.p')}</p></button>
            <button className="choice" disabled={busy} onClick={() => finish('mcq')}><h3>{t('p22.type.mcq')}</h3><p className="muted" style={{ margin: 0 }}>{t('p22.type.mcq.p')}</p></button>
          </div>
        </div>
      )}

      {err && <p className="err" role="alert">{err}</p>}
      <div className="row" style={{ marginTop: '1.5rem' }}>
        {step > 0 && <Button variant="ghost" onClick={() => setStep(step - 1)}>{t('auth.back')}</Button>}
        {step < 2 && <Button onClick={next}>{step === 1 && picked.length === 0 ? t('p22.skip') : t('p3.rd.continue')}</Button>}
      </div>
    </div>
  );
}
