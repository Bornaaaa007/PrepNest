import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n';
import { Badge, Button, Loading } from '../components/ui';
import { loadCodeProblems, loadSolved, saveSolved } from '../api/codeApi';
import { LANGUAGES, runTests, starterFor } from '../api/runners';
import '../styles/code.css';

const read = (id) => { try { return localStorage.getItem(`pn_code_${id}`); } catch { return null; } };
const save = (id, code) => { try { localStorage.setItem(`pn_code_${id}`, code); } catch { /* storage blocked */ } };

export default function CodePractice() {
  const [problems, setProblems] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { loadCodeProblems().then(setProblems, (e) => setError(e.message)); }, []);
  if (error) return <div className="container page"><p>{error}</p></div>;
  return problems ? <Editor problems={problems} /> : <Loading />;
}

function Editor({ problems }) {
  const { tr } = useI18n();
  const [problem, setProblem] = useState(() => problems.find((q) => q.level === 'Easy'));
  const [level, setLevel] = useState('Easy');
  const [code, setCode] = useState(() => read(problem.id) ?? problem.starter);
  const [lang, setLang] = useState('js');
  const [out, setOut] = useState(null);
  const [busy, setBusy] = useState(false);
  const gutter = useRef(null);
  const job = useRef(0);
  const [solved, setSolved] = useState([]);
  const [note, setNote] = useState('');
  useEffect(() => { loadSolved().then(setSolved, (e) => setNote(e.message)); }, []);
  const solvedIds = new Set(solved.map((r) => r.problem_id));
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
    const id = ++job.current;
    setBusy(true); setOut(null);
    const result = await runTests(lang, code, problem).catch((e) => ({ error: e.message }));
    if (id === job.current) { setOut(result); setBusy(false); }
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
    <div className="container page stack">
      <h1>{tr({ en: 'Code practice', bn: 'কোড প্র্যাকটিস' })}</h1>
      <p className="muted">{tr({ en: 'Short functions often asked in written rounds.', bn: 'লিখিত পরীক্ষায় প্রায়ই আসা ছোট ফাংশন।' })}</p>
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