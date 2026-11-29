import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Button } from '../components/ui';
import { earnCoins, COIN_RULES } from '../api/part3';
import { crossFieldDomain, employers, majors, findEmployer } from '../data/catalog';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';

const STEPS = ['major', 'employer', 'designation', 'type'];

export default function Onboarding() {
  const { t, tr } = useI18n();
  const { user, update, setUser } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [step, setStep] = useState(loc.state?.step ?? 0); // the readiness check sends users back to step 3
  const [sel, setSel] = useState({ major: user.prep?.major || '', employer: user.prep?.employer || '', designation: user.prep?.designation || '', track: user.prep?.track || '', readiness: user.prep?.readiness ?? null });
  const employer = findEmployer(sel.employer);

  const pick = (patch) => { setSel({ ...sel, ...patch }); setStep(step + 1); };
  const pickDesignation = async (d) => {
    const next = { ...sel, designation: d.id, track: d.track, readiness: null };
    setSel(next);
    if (crossFieldDomain(next.major, d.id)) { // major does not normally fit this post: run the basics check first (FR-4.2)
      await update({ prep: next });
      nav('/readiness');
      return;
    }
    setStep(step + 1);
  };
  const finish = async (type) => {
    const u = await update({ prep: { ...sel } });
    setUser(await earnCoins(u, 'profile', COIN_RULES.profile, 'Profile setup completed', 'profile')); // one-off coins (FR-9.3)
    nav(type === 'interview' ? '/interview/setup' : '/practice/setup');
  };

  return (
    <div className="page narrow">
      <div className="stepper" aria-label={`${step + 1} / ${STEPS.length}`}>
        {STEPS.map((s, i) => <span key={s} className={i < step ? 'done' : i === step ? 'now' : ''} />)}
      </div>
      <h1 style={{ fontSize: 'var(--step-3)' }}>{t(`onb.${STEPS[step]}.h`)}</h1>
      <p className="muted">{t(`onb.${STEPS[step]}.p`)}</p>

      {step === 0 && (
        <div className="option-list">
          {majors.filter((m) => m.active !== false).map((m) => <button key={m.id} className={`choice ${sel.major === m.id ? 'selected' : ''}`} onClick={() => pick({ major: m.id, readiness: null })}>{tr(m)}</button>)}
        </div>
      )}
      {step === 1 && (
        <div className="option-list">
          {employers.filter((e) => e.active !== false && e.designations.some((d) => d.active !== false)).map((e) => <button key={e.id} className={`choice ${sel.employer === e.id ? 'selected' : ''}`} onClick={() => pick({ employer: e.id, designation: '', readiness: null })}>{tr(e)}</button>)}
        </div>
      )}
      {step === 2 && (
        <div className="option-list">
          {employer.designations.filter((d) => d.active !== false).map((d) => <button key={d.id} className={`choice ${sel.designation === d.id ? 'selected' : ''}`} onClick={() => pickDesignation(d)}>{tr(d)}</button>)}
        </div>
      )}
      {step === 3 && (
        <div className="choice-grid">
          <button className="choice" onClick={() => finish('mcq')}><h3>{t('onb.mcq')}</h3><p className="muted" style={{ margin: 0 }}>{t('onb.mcq.p')}</p></button>
          <button className="choice" onClick={() => finish('interview')}><h3>{t('onb.interview')}</h3><p className="muted" style={{ margin: 0 }}>{t('onb.interview.p')}</p></button>
        </div>
      )}
      {step > 0 && <Button variant="ghost" onClick={() => setStep(step - 1)} className="" style={{ marginTop: '1.5rem' }}>{t('auth.back')}</Button>}

    </div>
  );
}
