
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import DeviceCheck from '../components/DeviceCheck';
import useNetwork from '../components/useNetwork';
import { demoSwitchedOn, setDemoSwitch } from '../api/demoMode';
import { Badge, Button, Field } from '../components/ui';
import { createInterview, parseCv } from '../api/part3';
import { findMajor } from '../data/catalog';
import { available, orgAllowance } from '../api/quota';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';
import { useOrgT } from '../i18n/orgsets';
import { orgIdOf, orgQuestions, toAppInterviewQuestion } from '../api/orgsets';
import { listCourses, planViva, recentVivaIds, toAppQuestion, vivaAvailable } from '../api/viva';

const MAX_CV = 5 * 1024 * 1024;
const CV_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];

export default function InterviewSetup() {
  const { t, tr, lang, msg } = useI18n();
  const { user, setUser } = useAuth();
  const nav = useNavigate();
  const ot = useOrgT();
  const ownQs = orgQuestions(orgIdOf(user), 'interview'); // interview questions uploaded by the student's organization
  const [source, setSource] = useState('bank');
  const canViva = user.role === 'personal' && vivaAvailable(); // personal (student) accounts only, and only with the backend session on
  const [kind, setKind] = useState('job'); // 'job' | 'viva'
  const [courses, setCourses] = useState(null);
  const [course, setCourse] = useState('');
  const [courseErr, setCourseErr] = useState(false);
  const viva = canViva && kind === 'viva';

  useEffect(() => {
    if (!viva || courses) return;
    setCourseErr(false);
    listCourses()
      .then((list) => { setCourses(list); setCourse((c) => c || list[0]?.id || ''); })
      .catch(() => setCourseErr(true));
  }, [viva, courses]);

  const [s, setS] = useState({
    lang,
    subtitles: true,
    minutes: 15,
    recording: false,
  });

  const [cv, setCv] = useState(null);
  const [parsing, setParsing] = useState(false);
  const [cvErr, setCvErr] = useState('');
  const [dev, setDev] = useState({ ready: false, audioOnly: false });
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [demo, setDemo] = useState(demoSwitchedOn);

  const network = useNetwork();
  const onDev = useCallback((d) => setDev(d), []);

  const pickCv = async (e) => {
    const f = e.target.files[0];

    setCvErr('');
    setCv(null);

    if (!f) return;

    if (!CV_TYPES.includes(f.type)) {
      setCvErr(t('p2.cv.type'));
      return;
    }

    if (f.size > MAX_CV) {
      setCvErr(t('p2.cv.size'));
      return;
    }

    setParsing(true);

    try {
      const parsed = await parseCv(
        f,
        user,
        tr(findMajor(user.prep.major))
      );
      setCv(parsed);
    } catch (error) {
      console.error('[cv] parsing failed:', error);
      setCvErr(error.message || 'Could not parse this CV.');
    } finally {
      setParsing(false);
    }
  };

  const updateCv = (field, value) => {
    setCv((current) => ({
      ...current,
      [field]: value,
    }));
  };

  const start = async () => {
    setBusy(true);
    setErr('');

    try {
      let vivaArgs = {};
      if (viva) {
        const picked = courses.find((c) => c.id === course);
        const plan = await planViva(course, s.minutes, await recentVivaIds(user.id, course)).catch(() => {
          throw new Error(t('p21.start.err'));
        });
        vivaArgs = { course, courseName: picked?.name || plan.course_name, vivaQuestions: plan.questions.map(toAppQuestion) };
      }

      const { session, user: u } = await createInterview(user, {
        lang: s.lang,
        subtitles: s.subtitles,
        minutes: s.minutes,
        audioOnly: dev.audioOnly,
        cv: viva ? null : cv,
        allowRecording: s.recording && !dev.audioOnly,
        ...vivaArgs,
        orgQuestions: !viva && ownQs.length && source === 'org' ? ownQs.map((q) => toAppInterviewQuestion(q, user.org?.name)) : null,
      });

      setUser(u);
      nav(`/interview/room/${session.id}`);
    } catch (e) {
      setErr(e.message);
      setBusy(false);
    }
  };

  if (available(user, 'interview') <= 0) {
    return (
      <div className="page narrow">
        <div className="empty">
          <h2>{t('p2.int.out')}</h2>
          <Button to="/pricing">{t('nav.pricing')}</Button>
        </div>
      </div>
    );
  }

  const canStart = dev.ready && consent && (!viva || (!!course && !!courses));
  const n = viva ? { dev: 2, consent: 3 } : { dev: 3, consent: 4 };

  return (
    <div className="page narrow stack">
      <h1 style={{ fontSize: 'var(--step-3)' }}>
        {t('p2.int.h')}
      </h1>

      <p className="muted">
        {t('p2.int.left', { n: available(user, 'interview') })}
      </p>

      {orgAllowance(user)?.interview > 0 && (
        <p style={{ margin: 0 }}>
          <Badge>
            {t('p6.pool.used', {
              org: user.org.name,
              n: orgAllowance(user).interview,
            })}
          </Badge>
        </p>
      )}

      <div className="panel">
        <h3>1. {t('p2.int.settings')}</h3>

        {canViva && (
          <Field label={t('p21.type')} as="select" value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="job">{t('p21.type.job')}</option>
            <option value="viva">{t('p21.type.viva')}</option>
          </Field>
        )}

        {viva && (
          <Field
            label={t('p21.course')}
            as="select"
            value={course}
            disabled={!courses}
            onChange={(e) => setCourse(e.target.value)}
            hint={courseErr ? t('p21.course.err') : courses ? t('p21.hint') : t('p21.course.loading')}
          >
            {(courses || []).map((c) => (
              <option key={c.id} value={c.id}>{t('p21.course.opt', { name: c.name, n: c.question_count })}</option>
            ))}
          </Field>
        )}

        {!viva && ownQs.length > 0 && (
          <Field
            label={ot('src')}
            as="select"
            value={source}
            onChange={(e) => setSource(e.target.value)}
            hint={source === 'org' ? ot('srcOrgHint') : undefined}
          >
            <option value="bank">{ot('srcBank')}</option>
            <option value="org">{ot('srcOrg', { org: user.org?.name || '', n: ownQs.length })}</option>
          </Field>
        )}

        <Field
          label={t('p2.int.lang')}
          as="select"
          value={s.lang}
          onChange={(e) => setS({ ...s, lang: e.target.value })}
        >
          <option value="en">English</option>
          <option value="bn">বাংলা</option>
        </Field>

        <Field
          label={t('p2.int.len')}
          as="select"
          value={s.minutes}
          onChange={(e) => setS({ ...s, minutes: Number(e.target.value) })}
        >
          {[10, 15, 20].map((m) => (
            <option key={m} value={m}>
              {t('p7.minutes', { n: m })}
            </option>
          ))}
        </Field>

        <label className="check">
          <input
            type="checkbox"
            checked={s.subtitles}
            onChange={(e) => setS({ ...s, subtitles: e.target.checked })}
          />
          <span>{t('p2.int.subs')}</span>
        </label>

        {!viva && <label className="check">
          <input
            type="checkbox"
            checked={demo}
            onChange={(e) => {
              setDemo(e.target.checked);
              setDemoSwitch(e.target.checked);
            }}
          />
          <span>{t('p20.demo.label')}</span>
        </label>}

        {!viva && (demo || network === 'offline') && (
          <p className="muted" role="status" style={{ margin: 0 }}>
            {network === 'offline' && !demo
              ? t('p20.demo.offline')
              : t('p20.demo.hint')}
          </p>
        )}
      </div>

      {!viva && <div className="panel">
        <h3>2. {t('p2.cv')}</h3>

        <Field
          label={t('p2.cv.label')}
          type="file"
          accept=".pdf,.docx"
          onChange={pickCv}
          error={cvErr}
          hint={t('p2.cv.hint')}
        />

        {parsing && (
          <p className="muted" role="status">
            {t('p3.cv.parsing')}
          </p>
        )}

        {cv && (
          <div className="stack">
            <Badge>{cv.fileName}</Badge>

            <p className="muted">{t('p3.cv.confirm')}</p>

            <Field
              label={t('p3.cv.edu')}
              value={cv.education || ''}
              onChange={(e) => updateCv('education', e.target.value)}
            />

            <Field
              label={t('p3.cv.skills')}
              value={cv.skills || ''}
              onChange={(e) => updateCv('skills', e.target.value)}
            />

            <Field
              label={t('p3.cv.projects')}
              value={cv.projects || ''}
              onChange={(e) => updateCv('projects', e.target.value)}
              hint={t('p3.cv.projects.hint')}
            />

            <Field
              label="Work experience (role and organization)"
              value={cv.experience || ''}
              onChange={(e) => updateCv('experience', e.target.value)}
              hint="Enter a role and organization from your CV, for example: Software Intern at ABC Ltd."
            />

            <Field
              label="Years of experience detected"
              type="number"
              min="0"
              max="40"
              value={cv.yearsOfExperience ?? 0}
              onChange={(e) => updateCv('yearsOfExperience', Number(e.target.value))}
            />

            <Field
              label={t('p3.cv.gap')}
              type="number"
              min="0"
              max="10"
              value={cv.gapYears ?? 0}
              onChange={(e) => updateCv('gapYears', Number(e.target.value))}
              hint={t('p3.cv.gap.hint')}
            />
          </div>
        )}
      </div>}

      <div>
        <h3>{n.dev}. {t('p2.dev')}</h3>
        <DeviceCheck onChange={onDev} />
      </div>

      <div className="panel">
        <h3>{n.consent}. {t('p2.consent')}</h3>

        <p>{t('p3.consent.what')}</p>

        <ul className="muted" style={{ paddingLeft: '1.2rem' }}>
          <li>{t('p3.consent.l1')}</li>
          <li>{t('p3.consent.l2')}</li>
          <li>{t('p3.consent.l3')}</li>
        </ul>

        <label className="check" style={{ marginBottom: '.7rem' }}>
          <input
            type="checkbox"
            checked={s.recording}
            disabled={dev.audioOnly}
            onChange={(e) => setS({ ...s, recording: e.target.checked })}
          />
          <span>{t('p3.consent.rec')}</span>
        </label>

        <label className="check">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
          />
          <span>{t('p2.consent.p')}</span>
        </label>
      </div>

      {err && (
        <p
          className="err"
          role="alert"
          style={{ color: 'var(--red)', fontWeight: 600 }}
        >
          {msg(err)}
        </p>
      )}

      <Button
        disabled={!canStart || parsing}
        loading={busy}
        onClick={start}
      >
        {t('p2.int.start')}
      </Button>

      {!canStart && (
        <p className="muted" style={{ marginTop: '-.5rem' }}>
          {t('p2.int.needs')}
        </p>
      )}
    </div>
  );
}
