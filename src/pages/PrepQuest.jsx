import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { charge } from '../api/wallet';
import { Badge, Button, EmptyState, Field, Loading, ProgressBar } from '../components/ui';
import { useToast } from '../components/Toast';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';
import { backendRole } from '../api/interviewQuestions';
import { accountAvailable, getProblems, getSolved, setSolved } from '../api/prepquest';
import { loadCodeProblems, loadSolved, saveSolved } from '../api/codeApi';
import { LANGUAGES, runTests, starterFor } from '../api/runners';
import '../styles/code.css';

const LEVELS = ['easy', 'medium', 'hard'];
const ROLES = ['Developer', 'IT', 'Data Analyst', 'AI/ML', 'Product Manager'];
const pretty = (topic) => topic.replace(/-/g, ' ');

// PAID MEMBERS ONLY: the compiler section. Marker only for now (shows the lock), access is not blocked.
const COMPILER_PAID_ONLY = true;

const read = (id) => { try { return localStorage.getItem(`pn_code_${id}`); } catch { return null; } };
const save = (id, code) => { try { localStorage.setItem(`pn_code_${id}`, code); } catch { /* storage blocked */ } };
const readRuns = (id) => { try { return JSON.parse(localStorage.getItem(`pn_runs_${id}`)) || []; } catch { return []; } };

function Compiler({ onRun, onSolved }) {
  const [problems, setProblems] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { loadCodeProblems().then(setProblems, (e) => setError(e.message)); }, []);
  if (error) return <p>{error}</p>;
  return problems ? <Editor problems={problems} onRun={onRun} onSolved={onSolved} /> : <Loading />;
}

// Accuracy = problems solved / problems attempted in the compiler. The graph follows it run by run.
function Stats({ solved, codeIds, history }) {
  const { tr } = useI18n();
  const runs = history.filter((r) => typeof r[0] === 'string'); // skips the old per-test entries
  const inRuns = new Set(runs.map((r) => r[0]));
  const tried = new Set([...codeIds].filter((id) => !inRuns.has(id)));
  const right = new Set(tried);
  const values = runs.map(([id, ok]) => { tried.add(id); if (ok) right.add(id); return right.size / tried.size; }).slice(-20);
  codeIds.forEach((id) => { tried.add(id); right.add(id); });
  const pts = values.map((v, i) => `${values.length === 1 ? 150 : (i * 300) / (values.length - 1)},${55 - v * 50}`);
  return (
    <div className="pq-stats">
      <div><b>{solved}</b><span>{tr({ en: 'problems solved', bn: 'সমাধান করা প্রশ্ন' })}</span></div>
      <div><b>{tried.size ? `${Math.round((right.size / tried.size) * 100)}%` : '–'}</b><span>{tr({ en: 'accuracy', bn: 'নির্ভুলতা' })}</span></div>
      <div>
        {pts.length ? (
          <svg viewBox="-4 0 308 60" role="img" aria-label={tr({ en: 'Accuracy by run', bn: 'প্রতি রানে নির্ভুলতা' })}>
            <polyline points={pts.join(' ')} fill="none" stroke="currentColor" strokeWidth="2" />
            {pts.map((p, i) => <circle key={i} cx={p.split(',')[0]} cy={p.split(',')[1]} r="3" fill="currentColor" />)}
          </svg>
        ) : <span>{tr({ en: 'Run code to start the graph', bn: 'গ্রাফ শুরু করতে কোড চালান' })}</span>}
      </div>
    </div>
  );
}

export default function PrepQuest() {
  const { t } = useI18n();
  const { user } = useAuth();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [problems, setProblems] = useState(null);
  const [solved, setSolvedIds] = useState(new Set());
  const [deviceOnly, setDeviceOnly] = useState(true);
  const [failed, setFailed] = useState(false);
  const [topic, setTopic] = useState('');
  const [role, setRole] = useState(() => { const r = backendRole(user?.prep); return ROLES.includes(r) ? r : ''; });
  const [hideSolved, setHideSolved] = useState(false);

  const [codeIds, setCodeIds] = useState(() => new Set());
  const [runs, setRuns] = useState(() => readRuns(user?.id));
  const onRun = useCallback((id, ok) => setRuns((old) => {
    const next = [...old, [id, ok]].slice(-200);
    try { localStorage.setItem(`pn_runs_${user?.id}`, JSON.stringify(next)); } catch { /* storage blocked */ }
    return next;
  }), [user?.id]);

  const level = LEVELS.includes(params.get('level')) ? params.get('level') : 'easy';

  useEffect(() => {
    let live = true;
    Promise.all([getProblems(), getSolved(user), accountAvailable(user)])
      .then(([p, s, acc]) => { if (!live) return; setProblems(p); setSolvedIds(s); setDeviceOnly(!acc); })
      .catch((e) => { console.log('[prepquest] load failed', e); if (live) { setFailed(true); setProblems([]); } });
    return () => { live = false; };
  }, [user]);

  const topics = useMemo(() => [...new Set((problems || []).flatMap((p) => p.topics))].sort(), [problems]);
  // Totals count the whole level; filters only change the list.
  const totals = useMemo(() => Object.fromEntries(LEVELS.map((l) => {
    const all = (problems || []).filter((p) => p.difficulty === l);
    return [l, { total: all.length, solved: all.filter((p) => solved.has(p.id)).length }];
  })), [problems, solved]);
  const overall = LEVELS.reduce((a, l) => ({ total: a.total + totals[l].total, solved: a.solved + totals[l].solved }), { total: 0, solved: 0 });

  if (!problems) return <Loading />;

  const shown = problems.filter((p) => p.difficulty === level
    && (!topic || p.topics.includes(topic))
    && (!role || p.suggested_roles.includes(role))
    && !(hideSolved && solved.has(p.id)));
  const filtered = !!(topic || role || hideSolved);
  const clear = () => { setTopic(''); setRole(''); setHideSolved(false); };

  const tick = async (p, checked) => {
    const before = solved;
    const next = new Set(before);
    if (checked) next.add(p.id); else next.delete(p.id);
    setSolvedIds(next); // update the screen at once
    try {
      const onAccount = await setSolved(user, p.id, checked);
      setDeviceOnly(!onAccount);
    } catch (e) {
      console.log('[prepquest] tick failed, undoing', e);
      setSolvedIds(before);
      toast(t('p19.saveFail'), 'error');
    }
  };

  return (
    <div className="page narrow stack">
      <div>
        <h1 className="pq-title">{t('p19.title')}</h1>
        <p className="muted" style={{ margin: '.5rem 0 0' }}>{t('p19.sub')}</p>
      </div>
      <Stats solved={overall.solved + codeIds.size} codeIds={codeIds} history={runs} />

      {failed && <div className="panel" role="alert">{t('p19.loadFail')}</div>}

      <div className="row" role="tablist">
        {LEVELS.map((l) => (
          <Button key={l} size="small" variant={l === level ? 'primary' : 'secondary'} role="tab" aria-selected={l === level}
            onClick={() => setParams({ level: l }, { replace: true })}>
            {t(`p19.${l}`)} · {totals[l].solved}/{totals[l].total}
          </Button>
        ))}
      </div>

      <div className="panel stack">
        <div className="row between">
          <strong>{t(`p19.${level}`)}</strong>
          <span className="muted">{t('p19.solved', { n: totals[level].solved, total: totals[level].total })}</span>
        </div>
        <ProgressBar value={totals[level].solved} max={totals[level].total || 1} label={t(`p19.${level}`)} />
      </div>

      <div className="row">
        <Field label={t('p19.topic')} as="select" value={topic} onChange={(e) => setTopic(e.target.value)}>
          <option value="">{t('p19.allTopics')}</option>
          {topics.map((x) => <option key={x} value={x}>{pretty(x)}</option>)}
        </Field>
        <Field label={t('p19.role')} as="select" value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="">{t('p19.allRoles')}</option>
          {ROLES.map((x) => <option key={x} value={x}>{x}</option>)}
        </Field>
        <label className="row" style={{ gap: '.4rem' }}>
          <input type="checkbox" checked={hideSolved} onChange={(e) => setHideSolved(e.target.checked)} />
          {t('p19.hideSolved')}
        </label>
      </div>

      {shown.length === 0 ? (
        <EmptyState title={t('p19.empty.h')} text={t('p19.empty.p')}
          action={filtered ? <Button variant="secondary" onClick={clear}>{t('p19.clear')}</Button> : undefined} />
      ) : shown.map((p) => {
        const done = solved.has(p.id);
        return (
          <div className="panel rule" key={p.id} style={{ opacity: done ? 0.65 : 1 }}>
            <div className="row" style={{ alignItems: 'flex-start', flexWrap: 'nowrap' }}>
              <input type="checkbox" checked={done} onChange={(e) => tick(p, e.target.checked)}
                aria-label={t('p19.tick', { title: p.title })} style={{ width: '1.4rem', height: '1.4rem', marginTop: '.2rem', flexShrink: 0 }} />
              <div className="stack" style={{ minWidth: 0 }}>
                <a href={p.url} target="_blank" rel="noopener noreferrer" title={t('p19.open')}
                  style={{ fontWeight: 600, textDecoration: done ? 'line-through' : undefined }}>{p.title}</a>
                <div className="row" style={{ gap: '.4rem' }}>
                  <Badge tone="amber">{p.platform}</Badge>
                  {p.topics.map((x) => <Badge key={x}>{pretty(x)}</Badge>)}
                </div>
                {p.companies?.length > 0 && <small className="muted">{p.companies.join(', ')}</small>}
              </div>
            </div>
          </div>
        );
      })}

      {deviceOnly && <p className="muted" style={{ fontSize: '.85rem' }}>{t('p19.device')}</p>}

      <Compiler onRun={onRun} onSolved={setCodeIds} />
    </div>
  );
}

function Editor({ problems, onRun, onSolved }) {
  const { tr } = useI18n();
  const [problem, setProblem] = useState(() => problems.find((q) => q.level === 'Easy'));
  const [level, setLevel] = useState('Easy');
  const [code, setCode] = useState(() => read(problem.id) ?? problem.starter);
  const [lang, setLang] = useState('js');
  const [out, setOut] = useState(null);
  const [busy, setBusy] = useState(false);
  const gutter = useRef(null);
  const job = useRef(0);
  const { user, setUser } = useAuth();
  const nav = useNavigate();
  const opened = user.codingUnlocked || [];
  const [solved, setSolved] = useState([]);
  const [note, setNote] = useState('');
  useEffect(() => { loadSolved().then(setSolved, (e) => setNote(e.message)); }, []);
  const solvedIds = new Set(solved.map((r) => r.problem_id));
  useEffect(() => { onSolved(new Set(solved.map((r) => r.problem_id))); }, [solved, onSolved]);
  const keep = (row) => setSolved((list) => [row, ...list.filter((r) => r.problem_id !== row.problem_id || r.language !== row.language)]);
  const openSolved = (row) => {
    const p = problems.find((q) => q.id === row.problem_id);
    save(key(p, row.language), row.code);
    setLevel(p.level); pick(p, row.language);
  };

  const key = (p, l) => (l === 'js' ? p.id : `${p.id}_${l}`);
  const edit = (value) => { setCode(value); save(key(problem, lang), value); };
  const pick = (next, nextLang = lang) => {
    job.current += 1; // ignore a run that belongs to the previous problem or language
    setProblem(next); setLang(nextLang); setCode(read(key(next, nextLang)) ?? starterFor(nextLang, next)); setOut(null); setBusy(false);
  };

  const run = async () => {
    if (busy) return;
    setBusy(true);
    if (!opened.includes(problem.id)) { // the first run of a new problem uses one; re-runs are free
      try {
        setUser((await charge(user, 'coding', problem.id)).user);
      } catch (e) { setBusy(false); if (e.code === 'quota') nav('/pricing'); else setNote(e.message); return; }
    }
    const id = ++job.current;
    setOut(null);
    const result = await runTests(lang, code, problem).catch((e) => ({ error: e.message }));
    if (id === job.current) { setOut(result); setBusy(false); }
    if (result.results?.length) onRun(problem.id, result.results.every((r) => r.pass));
    if (result.results?.length && result.results.every((r) => r.pass)) {
      saveSolved(problem.id, lang, code).then((row) => { keep(row); setNote(''); }, (e) => setNote(e.message));
    }
  };

  const onKeyDown = (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); run(); return; }
    if (e.key !== 'Tab' || e.shiftKey) return; // Shift+Tab still leaves the editor
    e.preventDefault();
    const el = e.target;
    el.setRangeText(lang === 'js' ? '  ' : '    ', el.selectionStart, el.selectionEnd, 'end');
    edit(el.value);
  };

  const passed = out?.results?.filter((r) => r.pass).length;

  return (
    <div className="stack">
      <div className="row">
        <select aria-label="Language" value={lang} onChange={(e) => pick(problem, e.target.value)}>
          {Object.entries(LANGUAGES).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
        </select>
        <select aria-label="Level" value={level} onChange={(e) => { setLevel(e.target.value); pick(problems.find((q) => q.level === e.target.value)); }}>
          {['Easy', 'Medium', 'Hard'].map((l) => <option key={l}>{l}</option>)}
        </select>
        <select aria-label="Problem" style={{ maxWidth: '100%' }} value={problem.id} onChange={(e) => pick(problems.find((q) => q.id === e.target.value))}>
          {problems.filter((q) => q.level === level).map((q) => <option key={q.id} value={q.id}>{solvedIds.has(q.id) ? '✓ ' : ''}{tr(q.title)}</option>)}
        </select>
      </div>
      <p style={{ whiteSpace: 'pre-line' }}><strong>{tr(problem.title)}:</strong> {problem.task}</p>
      {COMPILER_PAID_ONLY && (
        <p className="pq-lock">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
          {tr({ en: 'Paid members only', bn: 'শুধু পেইড সদস্যদের জন্য' })}
        </p>
      )}
      <div className="code-box">
        <pre ref={gutter} aria-hidden="true">{code.split('\n').map((_, i) => i + 1).join('\n')}</pre>
        <textarea aria-label={tr({ en: 'Code editor', bn: 'কোড এডিটর' })} value={code} wrap="off" spellCheck="false" autoCapitalize="off" autoCorrect="off"
          onChange={(e) => edit(e.target.value)} onKeyDown={onKeyDown} onScroll={(e) => { gutter.current.scrollTop = e.target.scrollTop; }} />
      </div>
      <div className="row">
        <Button onClick={run} loading={busy} disabled={busy}>{tr({ en: 'Run tests', bn: 'টেস্ট চালান' })}</Button>
        <Button variant="ghost" onClick={() => { edit(starterFor(lang, problem)); setOut(null); }}>{tr({ en: 'Reset', bn: 'রিসেট' })}</Button>
        <span className="muted">Ctrl + Enter</span>
      </div>
      <div aria-live="polite" className="stack">
        {out?.error && <p><Badge tone="red">Error</Badge> {out.error}</p>}
        {out?.results && <h3>{passed} / {out.results.length} {tr({ en: 'tests passed', bn: 'টেস্ট পাস' })}</h3>}
        {out?.results?.map((r, i) => (
          <p key={i} className="code-result">
            <Badge tone={r.pass ? '' : 'red'}>{r.pass ? '✓' : '✗'}</Badge>{' '}
            <code>{problem.fn}({r.args.map((a) => JSON.stringify(a)).join(', ')})</code>
            {!r.pass && <> → {r.got} ({tr({ en: 'expected', bn: 'প্রত্যাশিত' })} {JSON.stringify(r.expected)})</>}
          </p>
        ))}
        {out?.logs?.length > 0 && <pre className="code-log">{out.logs.join('\n')}</pre>}
      </div>
      {note && <p className="muted">{note}</p>}
      <h3>{tr({ en: 'Solved problems', bn: 'সমাধান করা প্রশ্ন' })} ({solvedIds.size})</h3>
      <div className="row">
        {solved.filter((r) => problems.some((q) => q.id === r.problem_id)).map((r) => (
          <Button key={`${r.problem_id}_${r.language}`} size="small" variant="secondary" onClick={() => openSolved(r)}>
            ✓ {tr(problems.find((q) => q.id === r.problem_id).title)} ({LANGUAGES[r.language]})
          </Button>
        ))}
      </div>
    </div>
  );
}