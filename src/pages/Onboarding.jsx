import { useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Badge, Button, Field } from '../components/ui';
import { earnCoins, COIN_RULES, prewarmGithub } from '../api/part3';
import { majors } from '../data/catalog';
import { degreeLevels, deriveProfile, emptyEducation, emptyJob, findRole, findSkill, skillList, targetRoles } from '../data/profile';
import { useAuth } from '../context/AuthContext';
import { extractCvText, suggestProfile } from '../utils/cv';

// Profile-based onboarding (requirements 4.3): education, experience, skills, target role, level check, session type.
const STEPS = ['education', 'experience', 'skills', 'role', 'level', 'type'];
const LAST = STEPS.length - 1;
const LEVEL_TONE = { fresher: '', junior: 'amber', mid: '' };
const FIT_TONE = { strong: '', partial: 'amber', gap: 'red' };
// English-only text (this page no longer switches language)
const STEP_TEXT = {
  "education": {
    "h": "Tell us about your education",
    "p": "Add each degree that matters for your target role. You can add more than one."
  },
  "experience": {
    "h": "Your work experience",
    "p": "Freshers can skip jobs and list projects or internships instead."
  },
  "skills": {
    "h": "Your skills and tools",
    "p": "Pick from the list and add your own."
  },
  "role": {
    "h": "Which role are you preparing for?",
    "p": "We start with three tech roles. Your choice sets your question set."
  },
  "level": {
    "h": "Your level and role fit",
    "p": "Worked out from your profile. You can edit your profile any time."
  }
};
const LEVEL_LABEL = {"fresher":"Fresher","junior":"Junior","mid":"Mid"};
const FIT_LABEL = {"strong":"Strong fit","partial":"Partial fit","gap":"Gap"};
const FIT_MSG = {"strong":"Your profile lines up well with this role.","partial":"Your profile fits part of this role.","gap":"Your profile has a clear gap for this role."};
const DEGREE_LABEL = {"diploma":"Diploma","bachelor":"Bachelor's","master":"Master's","phd":"PhD","other":"Other"};


export default function Onboarding() {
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
  const [github, setGithub] = useState(old.github || '');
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
    if (!/\.(pdf|docx)$/i.test(f.name) || f.size > 5 * 1024 * 1024) return setCvNote("Choose a PDF or .docx file up to 5 MB.");
    const found = suggestProfile(await extractCvText(f), { skills: skillList, majors });
    if (!found.skills.length && !found.education && found.years == null) return setCvNote("We could not find anything to fill in. Please enter your details below.");
    if (found.education) setEdu((cur) => (cur.some((e) => e.degree || e.field) ? cur : [{ ...emptyEducation(), ...found.education }]));
    if (found.skills.length) setSkills((cur) => [...new Set([...cur, ...found.skills])]);
    if (found.years != null) setExp((cur) => (cur.years === '' && !cur.fresher ? { ...cur, years: found.years } : cur));
    setCvNote(`Filled in what we found (${found.skills.length} skills). Please check every step.`);
  };

  const next = () => {
    setErr('');
    if (step === 0 && !edu.some((e) => e.degree && e.field)) return setErr("Add at least one degree with its level and field.");
    if (step === 1 && !exp.fresher && exp.years === '') return setErr("Enter your total years of experience, or tick the fresher box.");
    if (step === 3) return roleId ? toLevel() : setErr("Choose a target role to continue.");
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
      skills, extraSkills: extraList, level: derived.level, fit: derived.fit, github: github.trim(),
      readiness: sameGap ? old.readiness ?? null : null, // keep a finished basics quiz only while the gap and role are unchanged
    };
  };
   const toLevel = async () => {
    const prep = buildPrep();
    await update({ prep });
    void prewarmGithub(prep);
    setStep(4);
  };

  const toQuiz = async () => {
    const prep = buildPrep();
    await update({ prep });
    void prewarmGithub(prep);
    nav('/readiness');
  };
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
      <h1 style={{ fontSize: 'var(--step-3)' }}>{key === 'type' ? "How do you want to practice?" : STEP_TEXT[key].h}</h1>
      <p className="muted">{key === 'type' ? "You can switch any time." : STEP_TEXT[key].p}</p>

      {step === 0 && (
        <div className="stack">
          <div className="panel">
            <Field label={"Pre-fill from your CV (optional)"} type="file" accept=".pdf,.docx" onChange={prefillFromCv} hint={"PDF or Word (.docx), up to 5 MB. Read in your browser, not uploaded. You can edit everything."} />
            {cvNote && <p className="muted" role="status" style={{ marginBottom: 0 }}>{cvNote}</p>}
          </div>
          {edu.map((e, i) => (
            <div key={i} className="panel">
              <div className="row between"><strong>{`Degree ${i + 1}`}</strong>{edu.length > 1 && <Button variant="ghost" onClick={() => setEdu(edu.filter((_, k) => k !== i))}>{"Remove"}</Button>}</div>
              <div className="grid two">
                <Field label={"Degree level"} as="select" value={e.degree} onChange={(ev) => setEduAt(i, { degree: ev.target.value })}>
                  <option value="">{"Select"}</option>
                  {degreeLevels.map((d) => <option key={d.id} value={d.id}>{DEGREE_LABEL[d.id]}</option>)}
                </Field>
                <Field label={"Major or field of study"} as="select" value={e.field} onChange={(ev) => setEduAt(i, { field: ev.target.value })}>
                  <option value="">{"Select"}</option>
                  {majors.filter((m) => m.active !== false).map((m) => <option key={m.id} value={m.id}>{m?.en}</option>)}
                </Field>
                <Field label={"Institution"} value={e.institution} onChange={(ev) => setEduAt(i, { institution: ev.target.value })} />
                <Field label={"Graduation year"} type="number" min="1990" max="2040" value={e.year} onChange={(ev) => setEduAt(i, { year: ev.target.value })} />
              </div>
            </div>
          ))}
          <Button variant="secondary" onClick={() => setEdu([...edu, emptyEducation()])}>{"Add another degree"}</Button>
        </div>
      )}

      {step === 1 && (
        <div className="stack">
          <label className="row"><input type="checkbox" checked={exp.fresher} onChange={(ev) => setExp({ ...exp, fresher: ev.target.checked, years: ev.target.checked ? 0 : exp.years })} /> {"I am a fresher (no full-time job yet)"}</label>
          <Field label="GitHub or portfolio link (optional)" type="url" placeholder="https://github.com/your-username" hint="Interviewers may ask about the projects you link here." value={github} onChange={(ev) => setGithub(ev.target.value)} />
          {!exp.fresher && <Field label={"Total years of experience"} type="number" min="0" max="40" step="0.5" value={exp.years} onChange={(ev) => setExp({ ...exp, years: ev.target.value })} />}
          <p className="muted" style={{ margin: 0 }}>{exp.fresher ? "Add projects or internships: what you built, where, how long, and what you used." : "Add each job: role, company, how long, and key skills."}</p>
          {exp.items.map((j, i) => (
            <div key={i} className="panel">
              <div className="row between"><strong>{exp.fresher ? "Project or internship" : "Role"} {i + 1}</strong><Button variant="ghost" onClick={() => setExp({ ...exp, items: exp.items.filter((_, k) => k !== i) })}>{"Remove"}</Button></div>
              <div className="grid two">
                <Field label={exp.fresher ? "Project or internship" : "Role"} value={j.title} onChange={(ev) => setJobAt(i, { title: ev.target.value })} />
                <Field label={exp.fresher ? "Where (company, university or personal)" : "Company"} value={j.org} onChange={(ev) => setJobAt(i, { org: ev.target.value })} />
                <Field label={"Duration"} value={j.duration} onChange={(ev) => setJobAt(i, { duration: ev.target.value })} />
                <Field label={"Key skills"} hint={"Separate with commas"} value={j.skills} onChange={(ev) => setJobAt(i, { skills: ev.target.value })} />
              </div>
            </div>
          ))}
          <Button variant="secondary" onClick={() => setExp({ ...exp, items: [...exp.items, emptyJob()] })}>{exp.fresher ? "Add a project or internship" : "Add a job"}</Button>
        </div>
      )}

      {step === 2 && (
        <div className="stack">
          <div className="chips" role="group" aria-label={"Skills and tools"}>
            {skillList.map((s) => <button key={s.id} type="button" aria-pressed={skills.includes(s.id)} className={`choice ${skills.includes(s.id) ? 'selected' : ''}`} style={{ padding: '.5rem 1rem', borderRadius: 99 }} onClick={() => toggleSkill(s.id)}>{s?.en}</button>)}
          </div>
          <Field label={"Add your own skills"} hint={"Separate with commas"} value={extra} onChange={(ev) => setExtra(ev.target.value)} />
          <p className="muted" style={{ margin: 0 }}>{`${skills.length + extraList.length} selected`}</p>
        </div>
      )}

      {step === 3 && (
        <div className="option-list">
          {targetRoles.map((r) => <button key={r.id} className={`choice ${roleId === r.id ? 'selected' : ''}`} onClick={() => setRoleId(r.id)}>{r?.en}</button>)}
        </div>
      )}

      {step === 4 && role && (
        <div className="stack">
          <div className="panel lift">
            <div className="row">
              <div><span className="muted">{"Experience level"}</span><br /><Badge tone={LEVEL_TONE[derived.level]}>{LEVEL_LABEL[derived.level]}</Badge></div>
              <div><span className="muted">{"Role fit"} · {role?.en}</span><br /><Badge tone={FIT_TONE[derived.fit]}>{FIT_LABEL[derived.fit]}</Badge></div>
            </div>
            <p style={{ marginBottom: 0 }}>{FIT_MSG[derived.fit]} {derived.fieldMatch ? "Your degree matches this role." : "Your degree is not a usual match for this role."}</p>
          </div>
          <div className="grid two">
            <div className="panel"><strong>{"Skills that match this role"}</strong><div className="chips" style={{ marginTop: '.5rem' }}>{derived.matched.length ? derived.matched.map((id) => <span key={id} className="chip">{(findSkill(id))?.en}</span>) : <span className="muted">{"None yet"}</span>}</div></div>
            <div className="panel"><strong>{"Skills to build"}</strong><div className="chips" style={{ marginTop: '.5rem' }}>{derived.missing.length ? derived.missing.slice(0, 5).map((id) => <span key={id} className="chip">{(findSkill(id))?.en}</span>) : <span className="muted">{"None yet"}</span>}</div></div>
          </div>
          {derived.fit === 'gap' && (
            <div className="panel rule">
              <strong>{"Start with the basics"}</strong>
              <p style={{ margin: '.3rem 0 .8rem' }}>{"A short basics quiz (about 5 to 10 questions) shows where to begin. You can also continue without it."}</p>
              <Button variant="secondary" onClick={toQuiz}>{"Take the basics quiz"}</Button>
            </div>
          )}
          <Button onClick={() => setStep(LAST)}>{"Continue"}</Button>
        </div>
      )}

      {step === LAST && (
        <div className="choice-grid">
          <button className="choice" onClick={() => finish('mcq')}><h3>{"MCQ practice"}</h3><p className="muted" style={{ margin: 0 }}>{"Timed or instant-feedback question sets."}</p></button>
          <button className="choice" onClick={() => finish('interview')}><h3>{"Mock interview"}</h3><p className="muted" style={{ margin: 0 }}>{"Talk to an AI interviewer and get a detailed report."}</p></button>
        </div>
      )}

      {err && <p className="err" role="alert">{err}</p>}
      <div className="row" style={{ marginTop: '1.5rem' }}>
        {step > 0 && <Button variant="ghost" onClick={() => setStep(step - 1)}>{"Go back"}</Button>}
        {step <= 3 && <Button onClick={next}>{"Next"}</Button>}
      </div>
    </div>
  );
}