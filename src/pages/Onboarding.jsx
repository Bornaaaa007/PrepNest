import { useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Badge, Button, Field } from '../components/ui';
import { earnCoins, COIN_RULES } from '../api/part3';
import { majors } from '../data/catalog';
import { degreeLevels, deriveProfile, emptyEducation, emptyJob, findRole, findSkill, skillList, targetRoles } from '../data/profile';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';
import { extractCvText, suggestProfile } from '../utils/cv';

// Profile-based onboarding (requirements 4.3): education, experience, skills, target role, level check, session type.
const STEPS = ['education', 'experience', 'skills', 'role', 'level', 'type'];
const LAST = STEPS.length - 1;
const LEVEL_TONE = { fresher: '', junior: 'amber', mid: '' };
const FIT_TONE = { strong: '', partial: 'amber', gap: 'red' };

export default function Onboarding() {
  const { t, tr } = useI18n();
  const { user, update, setUser } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const old = user.prep || {};
  const [step, setStep] = useState(loc.state?.step ?? 0); // the basics quiz sends users back to the last step
  const [edu, setEdu] = useState(old.education?.length ? old.education : [emptyEducation()]);
  const [exp, setExp] = useState({ fresher: old.experience?.fresher ?? false, years: old.experience?.years ?? '', items: old.experience?.items?.length ? old.experience.items : [] });
  const [skills, setSkills] = useState(old.skills || []);
  const [extra, setExtra] = useState((old.extraSkills || []).join(', '));
  const [roleId, setRoleId] = useState(old.targetRole || '');
  const [err, setErr] = useState('');
  const [cvNote, setCvNote] = useState('');

  const extraList = useMemo(() => extra.split(',').map((x) => x.trim()).filter(Boolean), [extra]);
  const derived = useMemo(() => deriveProfile({ education: edu, experience: exp, skills, extraSkills: extraList, roleId }), [edu, exp, skills, extraList, roleId]);
  const role = findRole(roleId);

  const setEduAt = (i, patch) => setEdu(edu.map((e, k) => (k === i ? { ...e, ...patch } : e)));
  const setJobAt = (i, patch) => setExp({ ...exp, items: exp.items.map((j, k) => (k === i ? { ...j, ...patch } : j)) });
  const toggleSkill = (id) => setSkills(skills.includes(id) ? skills.filter((s) => s !== id) : [...skills, id]);

  // FR-6.1: read a CV in the browser and pre-fill what can be found; the user reviews and edits everything
  const prefillFromCv = async (ev) => {
    const f = ev.target.files[0]; ev.target.value = ''; setCvNote('');
    if (!f) return;
    if (!/\.(pdf|docx)$/i.test(f.name) || f.size > 5 * 1024 * 1024) return setCvNote(t('p17.cv.bad'));
    const found = suggestProfile(await extractCvText(f), { skills: skillList, majors });
    if (!found.skills.length && !found.education && found.years == null) return setCvNote(t('p17.cv.none'));
    if (found.education) setEdu((cur) => (cur.some((e) => e.degree || e.field) ? cur : [{ ...emptyEducation(), ...found.education }]));
    if (found.skills.length) setSkills((cur) => [...new Set([...cur, ...found.skills])]);
    if (found.years != null) setExp((cur) => (cur.years === '' && !cur.fresher ? { ...cur, years: found.years } : cur));
    setCvNote(t('p17.cv.done', { n: found.skills.length }));
  };

  const next = () => {
    setErr('');
    if (step === 0 && !edu.some((e) => e.degree && e.field)) return setErr(t('p11.err.edu'));
    if (step === 1 && !exp.fresher && exp.years === '') return setErr(t('p11.err.years'));
    if (step === 3) return roleId ? toLevel() : setErr(t('p11.err.role'));
    setStep(step + 1);
  };

  // Builds the saved profile. The older fields (major, employer, designation, track) stay in step so the
  // dashboard, readiness check and interview setup keep working.
  const buildPrep = () => {
    const field = edu.find((e) => e.field)?.field || 'other';
    const sameGap = old.designation === role.designation && derived.fit === 'gap';
    return {
      track: 'tech', employer: 'tech', designation: role.designation, major: field,
      targetRole: role.id, education: edu.filter((e) => e.degree || e.field),
      experience: { fresher: exp.fresher, years: exp.fresher ? 0 : Number(exp.years) || 0, items: exp.items.filter((j) => j.title.trim()) },
      skills, extraSkills: extraList, level: derived.level, fit: derived.fit,
      readiness: sameGap ? old.readiness ?? null : null, // keep a finished basics quiz only while the gap and role are unchanged
    };
  };
  const toLevel = async () => { await update({ prep: buildPrep() }); setStep(4); }; // FR-3.1: saving updates level and fit
  const toQuiz = async () => { await update({ prep: buildPrep() }); nav('/readiness'); };
  const finish = async (type) => {
    const u = await update({ prep: { ...(user.prep || buildPrep()) } });
    setUser(await earnCoins(u, 'profile', COIN_RULES.profile, 'Profile setup completed', 'profile')); // one-off coins (FR-9.3)
    nav(type === 'interview' ? '/interview/setup' : '/practice/setup');
  };

  const key = STEPS[step];
  return (
    <div className="page narrow">
      <div className="stepper" aria-label={`${step + 1} / ${STEPS.length}`}>
        {STEPS.map((s, i) => <span key={s} className={i < step ? 'done' : i === step ? 'now' : ''} />)}
      </div>
      <h1 style={{ fontSize: 'var(--step-3)' }}>{key === 'type' ? t('onb.type.h') : t(`p11.step.${key}.h`)}</h1>
      <p className="muted">{key === 'type' ? t('onb.type.p') : t(`p11.step.${key}.p`)}</p>

      {step === 0 && (
        <div className="stack">
          <div className="panel">
            <Field label={t('p17.cv.label')} type="file" accept=".pdf,.docx" onChange={prefillFromCv} hint={t('p17.cv.hint')} />
            {cvNote && <p className="muted" role="status" style={{ marginBottom: 0 }}>{cvNote}</p>}
          </div>
          {edu.map((e, i) => (
            <div key={i} className="panel">
              <div className="row between"><strong>{t('p11.edu.n', { n: i + 1 })}</strong>{edu.length > 1 && <Button variant="ghost" onClick={() => setEdu(edu.filter((_, k) => k !== i))}>{t('p11.remove')}</Button>}</div>
              <div className="grid two">
                <Field label={t('p11.edu.degree')} as="select" value={e.degree} onChange={(ev) => setEduAt(i, { degree: ev.target.value })}>
                  <option value="">{t('p11.select')}</option>
                  {degreeLevels.map((d) => <option key={d.id} value={d.id}>{t(d.key)}</option>)}
                </Field>
                <Field label={t('p11.edu.field')} as="select" value={e.field} onChange={(ev) => setEduAt(i, { field: ev.target.value })}>
                  <option value="">{t('p11.select')}</option>
                  {majors.filter((m) => m.active !== false).map((m) => <option key={m.id} value={m.id}>{tr(m)}</option>)}
                </Field>
                <Field label={t('p11.edu.inst')} value={e.institution} onChange={(ev) => setEduAt(i, { institution: ev.target.value })} />
                <Field label={t('p11.edu.year')} type="number" min="1990" max="2040" value={e.year} onChange={(ev) => setEduAt(i, { year: ev.target.value })} />
              </div>
            </div>
          ))}
          <Button variant="secondary" onClick={() => setEdu([...edu, emptyEducation()])}>{t('p11.edu.add')}</Button>
        </div>
      )}

      {step === 1 && (
        <div className="stack">
          <label className="row"><input type="checkbox" checked={exp.fresher} onChange={(ev) => setExp({ ...exp, fresher: ev.target.checked, years: ev.target.checked ? 0 : exp.years })} /> {t('p11.exp.fresher')}</label>
          {!exp.fresher && <Field label={t('p11.exp.years')} type="number" min="0" max="40" step="0.5" value={exp.years} onChange={(ev) => setExp({ ...exp, years: ev.target.value })} />}
          <p className="muted" style={{ margin: 0 }}>{exp.fresher ? t('p11.exp.hint.fresher') : t('p11.exp.hint.job')}</p>
          {exp.items.map((j, i) => (
            <div key={i} className="panel">
              <div className="row between"><strong>{exp.fresher ? t('p11.exp.ptitle') : t('p11.exp.role')} {i + 1}</strong><Button variant="ghost" onClick={() => setExp({ ...exp, items: exp.items.filter((_, k) => k !== i) })}>{t('p11.remove')}</Button></div>
              <div className="grid two">
                <Field label={exp.fresher ? t('p11.exp.ptitle') : t('p11.exp.role')} value={j.title} onChange={(ev) => setJobAt(i, { title: ev.target.value })} />
                <Field label={exp.fresher ? t('p11.exp.porg') : t('p11.exp.company')} value={j.org} onChange={(ev) => setJobAt(i, { org: ev.target.value })} />
                <Field label={t('p11.exp.dur')} value={j.duration} onChange={(ev) => setJobAt(i, { duration: ev.target.value })} />
                <Field label={t('p11.exp.skills')} hint={t('p11.sk.hint')} value={j.skills} onChange={(ev) => setJobAt(i, { skills: ev.target.value })} />
              </div>
            </div>
          ))}
          <Button variant="secondary" onClick={() => setExp({ ...exp, items: [...exp.items, emptyJob()] })}>{exp.fresher ? t('p11.exp.addproj') : t('p11.exp.addjob')}</Button>
        </div>
      )}

      {step === 2 && (
        <div className="stack">
          <div className="chips" role="group" aria-label={t('p11.sk.list')}>
            {skillList.map((s) => <button key={s.id} type="button" aria-pressed={skills.includes(s.id)} className={`choice ${skills.includes(s.id) ? 'selected' : ''}`} style={{ padding: '.5rem 1rem', borderRadius: 99 }} onClick={() => toggleSkill(s.id)}>{tr(s)}</button>)}
          </div>
          <Field label={t('p11.sk.extra')} hint={t('p11.sk.hint')} value={extra} onChange={(ev) => setExtra(ev.target.value)} />
          <p className="muted" style={{ margin: 0 }}>{t('p11.sk.count', { n: skills.length + extraList.length })}</p>
        </div>
      )}

      {step === 3 && (
        <div className="option-list">
          {targetRoles.map((r) => <button key={r.id} className={`choice ${roleId === r.id ? 'selected' : ''}`} onClick={() => setRoleId(r.id)}>{tr(r)}</button>)}
        </div>
      )}

      {step === 4 && role && (
        <div className="stack">
          <div className="panel lift">
            <div className="row">
              <div><span className="muted">{t('p11.lv.your')}</span><br /><Badge tone={LEVEL_TONE[derived.level]}>{t(`p11.lv.${derived.level}`)}</Badge></div>
              <div><span className="muted">{t('p11.fit.your')} · {tr(role)}</span><br /><Badge tone={FIT_TONE[derived.fit]}>{t(`p11.fit.${derived.fit}`)}</Badge></div>
            </div>
            <p style={{ marginBottom: 0 }}>{t(`p11.fit.msg.${derived.fit}`)} {derived.fieldMatch ? t('p11.lv.field.yes') : t('p11.lv.field.no')}</p>
          </div>
          <div className="grid two">
            <div className="panel"><strong>{t('p11.lv.matched')}</strong><div className="chips" style={{ marginTop: '.5rem' }}>{derived.matched.length ? derived.matched.map((id) => <span key={id} className="chip">{tr(findSkill(id))}</span>) : <span className="muted">{t('p11.lv.none')}</span>}</div></div>
            <div className="panel"><strong>{t('p11.lv.missing')}</strong><div className="chips" style={{ marginTop: '.5rem' }}>{derived.missing.length ? derived.missing.slice(0, 5).map((id) => <span key={id} className="chip">{tr(findSkill(id))}</span>) : <span className="muted">{t('p11.lv.none')}</span>}</div></div>
          </div>
          {derived.fit === 'gap' && (
            <div className="panel rule">
              <strong>{t('p11.gap.h')}</strong>
              <p style={{ margin: '.3rem 0 .8rem' }}>{t('p11.gap.p')}</p>
              <Button variant="secondary" onClick={toQuiz}>{t('p11.gap.quiz')}</Button>
            </div>
          )}
          <Button onClick={() => setStep(LAST)}>{t('p11.lv.continue')}</Button>
        </div>
      )}

      {step === LAST && (
        <div className="choice-grid">
          <button className="choice" onClick={() => finish('mcq')}><h3>{t('onb.mcq')}</h3><p className="muted" style={{ margin: 0 }}>{t('onb.mcq.p')}</p></button>
          <button className="choice" onClick={() => finish('interview')}><h3>{t('onb.interview')}</h3><p className="muted" style={{ margin: 0 }}>{t('onb.interview.p')}</p></button>
        </div>
      )}

      {err && <p className="err" role="alert">{err}</p>}
      <div className="row" style={{ marginTop: '1.5rem' }}>
        {step > 0 && <Button variant="ghost" onClick={() => setStep(step - 1)}>{t('auth.back')}</Button>}
        {step <= 3 && <Button onClick={next}>{t('mcq.next')}</Button>}
      </div>
    </div>
  );
}
