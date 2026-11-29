import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import * as p4 from '../api/part4';
import { SECTIONS, listening, reading, speaking, writing } from '../data/ielts';
import { LineChart } from '../components/charts';
import { Badge, Button, EmptyState, Loading, ProgressBar } from '../components/ui';
import { useToast } from '../components/Toast';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';

const Disclaimer = () => { const { t } = useI18n(); return <p className="muted" style={{ fontSize: '.85rem' }}>{t('p4.ie.disclaimer')}</p>; };
const fmtTime = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
const dateOf = (ts) => new Date(ts).toLocaleDateString();

// ====================================================================== HUB
export function IeltsHub() {
  const { t } = useI18n();
  const { user } = useAuth();
  const nav = useNavigate();
  const [attempts, setAttempts] = useState(null);
  useEffect(() => { p4.listIelts(user.id).then(setAttempts); }, [user.id]);
  if (!attempts) return <Loading />;

  const credits = p4.ieltsCredits(user);
  const latest = (s) => attempts.find((a) => a.section === s);
  const bands = SECTIONS.map((s) => latest(s)?.band).filter((b) => b != null);
  const overall = bands.length === 4 ? Math.round((bands.reduce((a, b) => a + b, 0) / 4) * 2) / 2 : null;
  const startMock = () => { p4.startMock(user.id); nav('/ielts/listening?mock=1'); };
  const chart = SECTIONS.map((s) => ({ name: t(`p4.ie.${s}`), points: [...attempts].reverse().filter((a) => a.section === s).map((a) => ({ label: dateOf(a.at), y: a.band })) })).filter((s) => s.points.length);

  return (
    <div className="page container stack">
      <div className="row between">
        <h1 style={{ fontSize: 'var(--step-3)', margin: 0 }}>{t('p4.ie.h')}</h1>
        <div className="row"><Badge tone={credits > 0 ? '' : 'red'}>{t('p4.ie.credits', { n: credits })}</Badge><Button to="/checkout/ielts-pack" variant="secondary" size="small">{t('p4.ie.buy')}</Button></div>
      </div>
      <Disclaimer />
      {credits <= 0 && <div className="panel rule" role="alert"><strong>{t('p4.ie.out')}</strong> <Link to="/checkout/ielts-pack">{t('p4.ie.buy')}</Link></div>}

      <div className="grid two">
        {SECTIONS.map((s) => (
          <div className="panel" key={s}>
            <div className="row between"><h3 style={{ margin: 0 }}>{t(`p4.ie.${s}`)}</h3>{latest(s) ? <Badge>{t('p4.ie.last', { b: latest(s).band })}</Badge> : <Badge tone="amber">{t('p4.ie.new')}</Badge>}</div>
            <p className="muted">{t(`p4.ie.${s}.p`)}</p>
            <Button to={`/ielts/${s}`} disabled={credits <= 0}>{t('p4.ie.practice')}</Button>
          </div>
        ))}
      </div>

      <div className="panel lift row between">
        <div><h3 style={{ margin: 0 }}>{t('p4.ie.mock')}</h3><p className="muted" style={{ margin: '.3rem 0 0' }}>{t('p4.ie.mock.p')}</p></div>
        <Button onClick={startMock} disabled={credits < 4}>{credits < 4 ? t('p4.ie.mock.need') : t('p4.ie.mock.start')}</Button>
      </div>

      <div className="panel">
        <div className="row between"><h3 style={{ margin: 0 }}>{t('p4.ie.progress')}</h3>{overall && <Badge>{t('p4.ie.overall', { b: overall })}</Badge>}</div>
        {chart.length ? <LineChart series={chart} yMax={9} yMin={0} label={t('p4.ie.progress')} /> : <p className="muted">{t('p4.ie.progress.empty')}</p>}
      </div>

      <h2 style={{ fontSize: 'var(--step-2)' }}>{t('p4.ie.history')}</h2>
      {attempts.length === 0 ? <EmptyState title={t('p4.ie.history.empty')} /> : (
        <div className="scroll-x"><table className="table">
          <thead><tr><th>{t('res.date')}</th><th>{t('p4.ie.section')}</th><th>{t('p4.ie.band')}</th><th>{t('p4.ie.detail')}</th></tr></thead>
          <tbody>{attempts.slice(0, 12).map((a) => <tr key={a.id}><td>{dateOf(a.at)}</td><td>{t(`p4.ie.${a.section}`)}</td><td><b>{a.band}</b></td><td className="muted">{a.detail}</td></tr>)}</tbody>
        </table></div>
      )}
    </div>
  );
}

// ====================================================================== RUNNER
export function IeltsRunner() {
  const { section } = useParams();
  const [params] = useSearchParams();
  const { user } = useAuth();
  const { t } = useI18n();
  if (!SECTIONS.includes(section)) return <Navigate to="/ielts" replace />;
  if (p4.ieltsCredits(user) <= 0) return <div className="page container"><EmptyState title={t('p4.ie.out')} action={<Button to="/checkout/ielts-pack">{t('p4.ie.buy')}</Button>} /></div>;
  const mock = params.get('mock') === '1';
  const Comp = { listening: ObjectiveRunner, reading: ObjectiveRunner, writing: WritingRunner, speaking: SpeakingRunner }[section];
  return <Comp key={section} section={section} mock={mock} />;
}

function Shell({ section, mock, timer, children }) {
  const { t } = useI18n();
  const idx = SECTIONS.indexOf(section);
  return (
    <div className="page container stack">
      <div className="row between">
        <div className="row"><Link to="/ielts">← {t('p4.ie.exit')}</Link><h1 style={{ fontSize: 'var(--step-2)', margin: 0 }}>{t(`p4.ie.${section}`)}</h1>{mock && <Badge tone="amber">{t('p4.ie.mock.step', { n: idx + 1 })}</Badge>}</div>
        {timer}
      </div>
      {children}
    </div>
  );
}

function useCountdown(seconds, onEnd, running = true) {
  const [left, setLeft] = useState(seconds);
  const end = useRef(onEnd); end.current = onEnd;
  useEffect(() => {
    if (!running) return undefined;
    const id = setInterval(() => setLeft((x) => { if (x <= 1) { clearInterval(id); setTimeout(() => end.current?.(), 0); return 0; } return x - 1; }), 1000);
    return () => clearInterval(id);
  }, [running]);
  return left;
}

/** After saving: show result, then go to the next mock section or back to the hub. */
function ResultFooter({ section, mock, band }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const i = SECTIONS.indexOf(section);
  if (mock && i < 3) return <Button to={`/ielts/${SECTIONS[i + 1]}?mock=1`}>{t('p4.ie.next', { s: t(`p4.ie.${SECTIONS[i + 1]}`) })}</Button>;
  if (mock) {
    const m = p4.getMock(user.id); const b = Object.values(m?.bands || {});
    const overall = b.length ? Math.round((b.reduce((a, c) => a + c, 0) / b.length) * 2) / 2 : band;
    return <div className="panel lift stack"><h3 style={{ margin: 0 }}>{t('p4.ie.mock.done')}</h3><b style={{ font: '800 2.4rem var(--font-head)' }}>{overall}</b>
      <div className="row">{SECTIONS.map((s) => <Badge key={s}>{t(`p4.ie.${s}`)}: {m?.bands?.[s] ?? '-'}</Badge>)}</div><Button to="/ielts" onClick={() => p4.clearMock(user.id)}>{t('p4.ie.back')}</Button></div>;
  }
  return <Button to="/ielts">{t('p4.ie.back')}</Button>;
}

function useSave(section, mock) {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const { t } = useI18n();
  return async (band, detail, extra = {}) => {
    try {
      const r = await p4.saveIelts(user, { section, band, detail, mock, ...extra });
      setUser(r.user); if (mock) p4.recordMock(user.id, section, band);
    } catch { toast(t('p4.ie.out'), 'error'); }
  };
}

// ---- Listening + Reading (auto-scored) ----
function ObjectiveRunner({ section, mock }) {
  const { t, tr } = useI18n();
  const test = (section === 'listening' ? listening : reading)[0];
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);
  const [plays, setPlays] = useState(0);
  const [speaking_, setSpeaking] = useState(false);
  const save = useSave(section, mock);
  const tts = typeof window !== 'undefined' && 'speechSynthesis' in window;

  const submit = async () => {
    if (result) return;
    window.speechSynthesis?.cancel();
    const g = p4.gradeObjective(test, answers);
    setResult(g);
    await save(g.band, `${g.correct}/${g.total}`);
  };
  const left = useCountdown(test.minutes * 60, submit, !result);

  const play = () => {
    if (!tts || plays >= 2) return;
    setPlays(plays + 1); setSpeaking(true);
    const synth = window.speechSynthesis; synth.cancel();
    test.script.forEach(([who, line], i) => {
      const u = new SpeechSynthesisUtterance(line); u.lang = 'en-GB'; u.rate = 0.92; u.pitch = who === 'A' ? 1 : 1.35;
      if (i === test.script.length - 1) u.onend = () => setSpeaking(false);
      synth.speak(u);
    });
  };
  useEffect(() => () => window.speechSynthesis?.cancel(), []);
  const set = (id, v) => !result && setAnswers((a) => ({ ...a, [id]: v }));
  const answered = Object.keys(answers).length;

  const renderQ = (q, n) => {
    const r = result?.items.find((i) => i.id === q.id);
    return (
      <div key={q.id} className="panel" style={r ? { borderLeft: `6px solid ${r.correct ? 'var(--green-700)' : 'var(--red)'}` } : undefined}>
        <p style={{ marginTop: 0 }}><b>{n + 1}.</b> {q.text}</p>
        {q.type === 'fill' && <input className="input" aria-label={`Answer ${n + 1}`} value={answers[q.id] || ''} disabled={!!result} onChange={(e) => set(q.id, e.target.value)} />}
        {q.type === 'mcq' && <div className="option-list">{q.options.map((o, i) => <button key={i} className={`choice ${answers[q.id] === i ? 'selected' : ''}`} onClick={() => set(q.id, i)}>{'ABCD'[i]}. {o}</button>)}</div>}
        {q.type === 'tfng' && <div className="row">{['true', 'false', 'ng'].map((v) => <button key={v} className={`btn small ${answers[q.id] === v ? '' : 'secondary'}`} onClick={() => set(q.id, v)}>{t(`p4.ie.${v}`)}</button>)}</div>}
        {r && !r.correct && <p style={{ margin: '.6rem 0 0', color: 'var(--red)' }}>{t('p4.ie.correct')}: <b>{q.type === 'fill' ? q.answers[0] : q.type === 'mcq' ? q.options[q.answer] : t(`p4.ie.${q.answer}`)}</b></p>}
      </div>
    );
  };

  return (
    <Shell section={section} mock={mock} timer={!result && <Badge tone={left < 60 ? 'red' : ''}>{t('p4.ie.time')} {fmtTime(left)}</Badge>}>
      <Disclaimer />
      {result && (
        <div className="panel lift stack">
          <h3 style={{ margin: 0 }}>{t('p4.ie.result')}</h3>
          <div className="grid three">
            <div className="stat"><b>{result.correct}/{result.total}</b>{t('p4.ie.rawscore')}</div>
            <div className="stat"><b>{result.raw}/40</b>{t('p4.ie.scaled')}</div>
            <div className="stat"><b>{result.band}</b>{t('p4.ie.band')}</div>
          </div>
          <ResultFooter section={section} mock={mock} band={result.band} />
        </div>
      )}
      {section === 'listening' ? (
        <div className="panel rule stack">
          <strong>{tr(test.title)}</strong>
          {tts ? <div className="row"><Button onClick={play} disabled={plays >= 2 || speaking_ || !!result}>{speaking_ ? t('p4.ie.playing') : t('p4.ie.play', { n: 2 - plays })}</Button><span className="muted">{t('p4.ie.play.hint')}</span></div> : <p>{t('p4.ie.notts')}</p>}
          {(result || !tts) && <details open={!tts}><summary>{t('p4.ie.transcript')}</summary>{test.script.map(([w, l], i) => <p key={i} style={{ margin: '.3rem 0' }}><b>{w}:</b> {l}</p>)}</details>}
        </div>
      ) : (
        <div className="panel rule"><h3 style={{ marginTop: 0 }}>{tr(test.title)}</h3>{test.passage.map((p, i) => <p key={i}><b>{String.fromCharCode(65 + i)}</b> {p}</p>)}</div>
      )}
      {test.questions.map(renderQ)}
      {!result && <div className="row between"><span className="muted">{t('p4.ie.answered', { a: answered, n: test.questions.length })}</span><Button onClick={submit}>{t('p4.ie.submit')}</Button></div>}
    </Shell>
  );
}

// ---- Writing ----
function WritingRunner({ section, mock }) {
  const { t } = useI18n();
  const [which, setWhich] = useState('task2');
  const [pick, setPick] = useState(0);
  const task = writing[which][which === 'task2' ? pick : 0];
  const [texts, setTexts] = useState({});
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);
  const save = useSave(section, mock);
  const text = texts[task.id] || '';
  const words = (text.trim().match(/[\p{L}\p{N}'-]+/gu) || []).length;
  const secs = which === 'task1' ? 1200 : 2400;
  const left = useCountdown(secs, () => {}, !res);

  const submit = async () => {
    setBusy(true);
    const g = await p4.gradeWriting(task, text);
    setRes(g); setBusy(false);
    await save(g.band, `${which === 'task1' ? 'Task 1' : 'Task 2'} · ${g.words} words`);
  };
  return (
    <Shell section={section} mock={mock} timer={!res && <Badge tone={left < 60 ? 'red' : ''}>{t('p4.ie.time')} {fmtTime(left)}</Badge>}>
      <Disclaimer />
      {!res && <div className="row" role="tablist">{['task1', 'task2'].map((k) => <button key={k} role="tab" aria-selected={which === k} className={`btn small ${which === k ? '' : 'secondary'}`} onClick={() => { setWhich(k); setPick(0); }}>{t(`p4.ie.w.${k}`)}</button>)}
        {which === 'task2' && writing.task2.length > 1 && <Button variant="ghost" size="small" onClick={() => setPick((pick + 1) % writing.task2.length)}>{t('p4.ie.w.other')}</Button>}</div>}
      <div className="panel rule">
        <p style={{ marginTop: 0 }}><b>{t(`p4.ie.w.${which}`)}</b> · {t('p4.ie.w.min', { n: task.minWords })}</p>
        <p>{task.prompt}</p>
        {task.table && <div className="scroll-x"><table className="table"><thead><tr>{task.table.head.map((h) => <th key={h}>{h}</th>)}</tr></thead><tbody>{task.table.rows.map((r) => <tr key={r[0]}>{r.map((c, i) => <td key={i}>{c}</td>)}</tr>)}</tbody></table></div>}
      </div>
      {!res ? (
        <>
          <textarea className="textarea" rows={14} aria-label={t('p4.ie.w.box')} placeholder={t('p4.ie.w.box')} value={text} onChange={(e) => setTexts({ ...texts, [task.id]: e.target.value })} style={{ width: '100%' }} />
          <div className="row between"><span style={{ color: words >= task.minWords ? 'var(--green-700)' : 'var(--ink-soft)' }}>{t('p4.ie.w.count', { n: words, m: task.minWords })}</span><Button loading={busy} disabled={words < 20} onClick={submit}>{t('p4.ie.w.eval')}</Button></div>
        </>
      ) : (
        <div className="panel lift stack">
          <div className="row between"><h3 style={{ margin: 0 }}>{t('p4.ie.result')}</h3><b style={{ font: '800 2.4rem var(--font-head)' }}>{res.band}</b></div>
          {['tr', 'cc', 'lr', 'gra'].map((k) => <div key={k}><div className="row between"><span>{t(`p4.ie.crit.${k}`)}</span><b>{res.criteria[k]}</b></div><ProgressBar value={res.criteria[k]} max={9} label={t(`p4.ie.crit.${k}`)} /></div>)}
          <h4 style={{ marginBottom: 0 }}>{t('p4.ie.feedback')}</h4>
          <ul>{res.tips.length ? res.tips.map((k) => <li key={k}>{t(`p4.ie.tip.${k}`)}</li>) : <li>{t('p4.ie.tip.good')}</li>}</ul>
          {res.issues.length > 0 && <p className="muted">{t('p4.ie.issues')}: {res.issues.join(', ')}</p>}
          <ResultFooter section={section} mock={mock} band={res.band} />
        </div>
      )}
    </Shell>
  );
}

// ---- Speaking (reuses browser TTS + speech recognition, typed fallback) ----
function SpeakingRunner({ section, mock }) {
  const { t } = useI18n();
  const steps = useMemo(() => [
    ...speaking.part1.map((q) => ({ part: 1, q })),
    { part: 2, q: speaking.part2.cue, points: speaking.part2.points },
    ...speaking.part3.map((q) => ({ part: 3, q })),
  ], []);
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState([]);
  const [text, setText] = useState('');
  const [conf, setConf] = useState([]);
  const [listening_, setListening] = useState(false);
  const [prep, setPrep] = useState(false);
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);
  const rec = useRef(null);
  const save = useSave(section, mock);
  const step = steps[i];
  const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);

  const ask = () => { if (!('speechSynthesis' in window)) return; window.speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(step.q); u.lang = 'en-GB'; u.rate = 0.95; window.speechSynthesis.speak(u); };
  useEffect(() => { setText(''); setConf([]); setPrep(step.part === 2); const id = setTimeout(ask, 300); return () => { clearTimeout(id); window.speechSynthesis?.cancel(); rec.current?.stop(); }; }, [i]); // eslint-disable-line
  const prepLeft = useCountdown(60, () => setPrep(false), prep);

  const mic = () => {
    if (!SR) return;
    if (listening_) { rec.current?.stop(); return; }
    const r = new SR(); r.lang = 'en-GB'; r.continuous = true; r.interimResults = false;
    r.onresult = (e) => { const last = e.results[e.results.length - 1]; setText((x) => `${x} ${last[0].transcript}`.trim()); setConf((c) => [...c, last[0].confidence]); };
    r.onend = () => setListening(false); r.onerror = () => setListening(false);
    rec.current = r; r.start(); setListening(true);
  };
  const next = async () => {
    rec.current?.stop();
    const entry = { part: step.part, q: step.q, text, confidence: conf.length ? conf.reduce((a, b) => a + b, 0) / conf.length : null };
    const all = [...answers, entry]; setAnswers(all);
    if (i < steps.length - 1) { setI(i + 1); return; }
    setBusy(true);
    const g = await p4.gradeSpeaking(all); setRes(g); setBusy(false);
    await save(g.band, `${g.words} words`);
  };

  if (res) return (
    <Shell section={section} mock={mock}>
      <Disclaimer />
      <div className="panel lift stack">
        <div className="row between"><h3 style={{ margin: 0 }}>{t('p4.ie.result')}</h3><b style={{ font: '800 2.4rem var(--font-head)' }}>{res.band}</b></div>
        {['fluency', 'vocabulary', 'grammar', 'pronunciation'].map((k) => res.criteria[k] == null
          ? <p key={k} className="muted" style={{ margin: 0 }}>{t(`p4.ie.crit.${k}`)}: {t('p4.ie.pron.na')}</p>
          : <div key={k}><div className="row between"><span>{t(`p4.ie.crit.${k}`)}</span><b>{res.criteria[k]}</b></div><ProgressBar value={res.criteria[k]} max={9} label={t(`p4.ie.crit.${k}`)} /></div>)}
        <p className="muted">{t('p4.ie.s.fillers', { n: res.fillers })}{res.issues.length ? ` · ${t('p4.ie.issues')}: ${res.issues.join(', ')}` : ''}</p>
        <details><summary>{t('p4.ie.transcript')}</summary>{answers.map((a, k) => <p key={k}><b>P{a.part}:</b> {a.q}<br />{a.text || '-'}</p>)}</details>
        <ResultFooter section={section} mock={mock} band={res.band} />
      </div>
    </Shell>
  );

  return (
    <Shell section={section} mock={mock} timer={<Badge>{t('p4.ie.s.part', { p: step.part })} · {i + 1}/{steps.length}</Badge>}>
      <Disclaimer />
      <ProgressBar value={i} max={steps.length} label="Progress" />
      <div className="panel rule stack">
        <h3 style={{ margin: 0 }}>{step.q}</h3>
        {step.points && <ul>{step.points.map((p) => <li key={p}>{p}</li>)}</ul>}
        <Button variant="secondary" size="small" onClick={ask}>{t('p4.ie.s.repeat')}</Button>
      </div>
      {prep ? (
        <div className="panel"><p>{t('p4.ie.s.prep', { n: prepLeft })}</p><Button variant="secondary" onClick={() => setPrep(false)}>{t('p4.ie.s.skipprep')}</Button></div>
      ) : (
        <>
          <textarea className="textarea" rows={6} style={{ width: '100%' }} aria-label={t('p4.ie.s.box')} placeholder={t('p4.ie.s.box')} value={text} onChange={(e) => setText(e.target.value)} />
          <div className="row between">
            {SR ? <Button variant={listening_ ? 'danger' : 'secondary'} onClick={mic}>{listening_ ? t('p4.ie.s.stop') : t('p4.ie.s.mic')}</Button> : <span className="muted">{t('p4.ie.s.nomic')}</span>}
            <Button loading={busy} onClick={next}>{i === steps.length - 1 ? t('p4.ie.s.finish') : t('p4.ie.s.next')}</Button>
          </div>
        </>
      )}
    </Shell>
  );
}
