import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Modal } from '../components/ui';
import { employers, majors, findEmployer } from '../data/catalog';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';

const STEPS = ['major', 'employer', 'designation', 'type'];

export default function Onboarding() {
  const { t, tr } = useI18n();
  const { user, update } = useAuth();
  const nav = useNavigate();
  const [step, setStep] = useState(0);
  const [sel, setSel] = useState({ major: user.prep?.major || '', employer: user.prep?.employer || '', designation: user.prep?.designation || '', track: user.prep?.track || '' });
  const [soon, setSoon] = useState(false);
  const employer = findEmployer(sel.employer);

  const pick = (patch) => { setSel({ ...sel, ...patch }); setStep(step + 1); };
  const finish = async (type) => {
    await update({ prep: { ...sel } });
    if (type === 'interview') { setSoon(true); return; }
    nav('/practice/setup');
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
          {majors.map((m) => <button key={m.id} className={`choice ${sel.major === m.id ? 'selected' : ''}`} onClick={() => pick({ major: m.id })}>{tr(m)}</button>)}
        </div>
      )}
      {step === 1 && (
        <div className="option-list">
          {employers.map((e) => <button key={e.id} className={`choice ${sel.employer === e.id ? 'selected' : ''}`} onClick={() => pick({ employer: e.id, designation: '' })}>{tr(e)}</button>)}
        </div>
      )}
      {step === 2 && (
        <div className="option-list">
          {employer.designations.map((d) => <button key={d.id} className={`choice ${sel.designation === d.id ? 'selected' : ''}`} onClick={() => pick({ designation: d.id, track: d.track })}>{tr(d)}</button>)}
        </div>
      )}
      {step === 3 && (
        <div className="choice-grid">
          <button className="choice" onClick={() => finish('mcq')}><h3>{t('onb.mcq')}</h3><p className="muted" style={{ margin: 0 }}>{t('onb.mcq.p')}</p></button>
          <button className="choice" onClick={() => finish('interview')}><h3>{t('onb.interview')}</h3><p className="muted" style={{ margin: 0 }}>{t('onb.interview.p')}</p></button>
        </div>
      )}
      {step > 0 && <Button variant="ghost" onClick={() => setStep(step - 1)} className="" style={{ marginTop: '1.5rem' }}>{t('auth.back')}</Button>}

      {soon && (
        <Modal title={t('soon.interview.h')} onClose={() => setSoon(false)}
          actions={<><Button variant="secondary" onClick={() => nav('/dashboard')}>{t('nav.dashboard')}</Button><Button onClick={() => nav('/practice/setup')}>{t('soon.cta')}</Button></>}>
          <p>{t('soon.interview.p')}</p>
        </Modal>
      )}
    </div>
  );
}
