import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import * as adm from '../../api/admin';
import { Badge, Button, EmptyState, Field, Loading, Modal } from '../../components/ui';
import { useToast } from '../../components/Toast';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../i18n';
import { createMatcher, duplicateIds } from '../../utils/similar';
import { readXlsx } from '../../utils/xlsx';
import RichText from '../../components/RichText';
import { activeExpertsSync, creditFor } from '../../api/experts';
import { TYPES, LEVELS, typeOf, levelOf, typesIn, rubricLines } from '../../data/questionTypes';

const TONE = { approved: '', pending: 'amber', archived: 'red' };
const PAGE = 25;
const blank = () => ({ type: 'mcq', level: 'all', reference: '', rubric: '', subject: '', topic: '', difficulty: 'medium', lang: 'en', text: '', options: ['', '', '', ''], answer: 0, explanation: '', employer: 'General', designation: '', year: new Date().getFullYear(), source: 'Admin panel', tracks: ['tech'] });

function download(rows, name) {
  const csv = rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
  const url = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  URL.revokeObjectURL(url);
}

export default function AdminQuestions() {
  const { t } = useI18n();
  const { user: actor } = useAuth();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [rows, setRows] = useState(null);
  const [f, setF] = useState({ q: '', status: params.get('status') || 'all', subject: 'all', difficulty: 'all', lang: 'all', type: 'all' });
  const [limit, setLimit] = useState(PAGE);
  const [edit, setEdit] = useState(null);
  const [imp, setImp] = useState(false);
  const [sel, setSel] = useState([]);
  const load = useCallback(() => adm.listQuestions().then(setRows), []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { // deep link from Flagged questions: /admin/questions?edit=<id>
    const id = params.get('edit');
    if (id && rows) { const q = rows.find((x) => x.id === id); if (q) setEdit({ ...q }); setParams({}, { replace: true }); }
  }, [params, rows, setParams]);

  const dupes = useMemo(() => duplicateIds(rows || []), [rows]);
  const present = useMemo(() => typesIn(rows || []), [rows]); // only offer the types the bank has
  const subjects = useMemo(() => [...new Set((rows || []).map((r) => r.subject))].sort(), [rows]);
  const shown = useMemo(() => (rows || []).filter((r) => (
    (!f.q || `${r.text} ${r.topic}`.toLowerCase().includes(f.q.toLowerCase())) && (f.status === 'all' || (f.status === 'dup' ? dupes.has(r.id) : r.status === f.status))
    && (f.subject === 'all' || r.subject === f.subject) && (f.difficulty === 'all' || r.difficulty === f.difficulty) && (f.lang === 'all' || r.lang === f.lang) && (f.type === 'all' || typeOf(r) === f.type)
  )), [rows, f, dupes]);
  if (!rows) return <Loading />;
  const set = (k) => (e) => { setF({ ...f, [k]: e.target.value }); setLimit(PAGE); setSel([]); };
  const bulk = async (ids, status) => { await adm.setQuestionStatus(actor, ids, status); toast(t('p5.q.updated', { n: ids.length })); setSel([]); load(); };
  const page = shown.slice(0, limit);
  const allOn = page.length > 0 && page.every((r) => sel.includes(r.id));

  return (
    <>
      <div className="row between">
        <h1>{t('p5.q.h')}</h1>
        <div className="row">
          <Button variant="secondary" onClick={() => download([['id', 'status', 'subject', 'topic', 'difficulty', 'lang', 'text', 'optionA', 'optionB', 'optionC', 'optionD', 'answer', 'type', 'level', 'reference', 'rubric'], ...rows.map((r) => [r.id, r.status, r.subject, r.topic, r.difficulty, r.lang, r.text, ...[0, 1, 2, 3].map((i) => r.options?.[i] ?? ''), 'ABCD'[r.answer] ?? '', typeOf(r), levelOf(r), r.reference ?? '', rubricLines(r.rubric).join(' | ')])], 'questions.csv')}>{t('p5.q.export')}</Button>
          <Button variant="secondary" onClick={() => setImp(true)}>{t('p5.q.import')}</Button>
          <Button onClick={() => setEdit(blank())}>{t('p5.q.add')}</Button>
        </div>
      </div>
      <div className="toolbar">
        <Field className="grow" label={t('p5.search')} value={f.q} onChange={set('q')} placeholder={t('p5.q.search.ph')} />
        <Field as="select" label={t('p5.status')} value={f.status} onChange={set('status')}>
          <option value="all">{t('p5.all')}</option>{Object.keys(TONE).map((k) => <option key={k} value={k}>{t(`p5.q.st.${k}`)}</option>)}
          <option value="dup">{t('p8.dup.filter', { n: dupes.size })}</option>
        </Field>
        <Field as="select" label={t('p5.q.subject')} value={f.subject} onChange={set('subject')}>
          <option value="all">{t('p5.all')}</option>{subjects.map((s) => <option key={s}>{s}</option>)}
        </Field>
        <Field as="select" label={t('p5.q.diff')} value={f.difficulty} onChange={set('difficulty')}>
          <option value="all">{t('p5.all')}</option>{adm.DIFFS.map((d) => <option key={d} value={d}>{d}</option>)}
        </Field>
        <Field as="select" label={t('p5.q.lang')} value={f.lang} onChange={set('lang')}>
          <option value="all">{t('p5.all')}</option><option value="en">English</option><option value="bn">বাংলা</option>
        </Field>
        {present.length > 1 && (
          <Field as="select" label={t('p13.type')} value={f.type} onChange={set('type')}>
            <option value="all">{t('p5.all')}</option>{present.map((k) => <option key={k} value={k}>{t(`p13.type.${k}`)}</option>)}
          </Field>
        )}
      </div>
      {sel.length > 0 && (
        <div className="panel rule row between">
          <span>{t('p5.q.selected', { n: sel.length })}</span>
          <div className="row"><Button size="small" onClick={() => bulk(sel, 'approved')}>{t('p5.q.approve')}</Button><Button size="small" variant="secondary" onClick={() => bulk(sel, 'archived')}>{t('p5.q.archive')}</Button></div>
        </div>
      )}
      {!shown.length ? <EmptyState title={t('p5.none')} /> : (
        <div className="scroll-x">
          <table className="table">
            <thead><tr><th><input type="checkbox" aria-label={t('p5.selectall')} checked={allOn} onChange={() => setSel(allOn ? [] : page.map((r) => r.id))} /></th><th>{t('p5.q.question')}</th><th>{t('p5.q.subject')}</th><th>{t('p5.q.diff')}</th><th>{t('p5.q.meta')}</th><th>{t('p5.status')}</th><th /></tr></thead>
            <tbody>{page.map((r) => (
              <tr key={r.id}>
                <td><input type="checkbox" aria-label={r.id} checked={sel.includes(r.id)} onChange={() => setSel(sel.includes(r.id) ? sel.filter((x) => x !== r.id) : [...sel, r.id])} /></td>
                <td className="q-cell">{r.text}<small>{r.lang === 'bn' ? 'বাংলা' : 'EN'} · {r.id}</small>{typeOf(r) !== 'mcq' && <Badge tone="amber">{t(`p13.type.${typeOf(r)}`)}</Badge>} {dupes.has(r.id) && <Badge tone="amber">{t('p8.dup.badge')}</Badge>}</td>
                <td>{r.subject}<br /><small className="muted">{r.topic}</small></td><td>{r.difficulty}</td>
                <td><small>{r.employer}{r.year ? ` · ${r.year}` : ''}<br />{r.source}{levelOf(r) !== 'all' && <><br />{t(`p13.level.${levelOf(r)}`)}</>}{r.credit && <><br />{t('p15.credit.by', { n: r.credit })}</>}</small></td>
                <td><Badge tone={TONE[r.status]}>{t(`p5.q.st.${r.status}`)}</Badge></td>
                <td className="row"><Button size="small" variant="ghost" onClick={() => setEdit({ ...r })}>{t('p5.edit')}</Button>
                  {r.status !== 'approved' && <Button size="small" onClick={() => bulk([r.id], 'approved')}>{t('p5.q.approve')}</Button>}
                  {r.status !== 'archived' && <Button size="small" variant="secondary" onClick={() => bulk([r.id], 'archived')}>{t('p5.q.archive')}</Button>}</td>
              </tr>))}
            </tbody>
          </table>
        </div>
      )}
      <div className="row between"><span className="muted">{t('p5.showing', { a: page.length, b: shown.length })}</span>{shown.length > limit && <Button variant="secondary" size="small" onClick={() => setLimit(limit + PAGE)}>{t('p5.more')}</Button>}</div>
      {edit && <Editor bank={rows} q={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }} actor={actor} t={t} toast={toast} />}
      {imp && <Importer bank={rows} onClose={() => setImp(false)} onDone={() => { setImp(false); load(); }} actor={actor} t={t} toast={toast} />}
    </>
  );
}

function Editor({ bank, q: init, onClose, onSaved, actor, t, toast }) {
  const [q, setQ] = useState({ ...init, type: typeOf(init), level: levelOf(init), reference: init.reference || '', rubric: rubricLines(init.rubric).join('\n'), options: init.options?.length === 4 ? init.options : ['', '', '', ''], answer: init.answer ?? 0 });
  const [errs, setErrs] = useState([]);
  const [busy, setBusy] = useState(false);
  const experts = useMemo(() => activeExpertsSync(), []);
  const up = (k, v) => setQ((x) => ({ ...x, [k]: v }));
  const match = useMemo(() => createMatcher(bank), [bank]);
  const twins = match(q);
  const err = (k) => (errs.includes(k) ? t(`p5.q.err.${k}`) : undefined);
  const save = async () => {
    const e = adm.validateQuestion({ ...q, rubric: rubricLines(q.rubric) }); setErrs(e);
    if (e.length) return;
    setBusy(true);
    try { await adm.saveQuestion(actor, { ...q, rubric: rubricLines(q.rubric), year: Number(q.year) || undefined }); toast(t('p5.saved')); onSaved(); } finally { setBusy(false); }
  };
  return (
    <Modal title={t(q.id ? 'p5.q.edit' : 'p5.q.add')} onClose={onClose}
      actions={<><Button variant="secondary" onClick={onClose}>{t('p4.cancel')}</Button><Button loading={busy} onClick={save}>{t('p5.save')}</Button></>}>
      <div className="wide-form stack">
        {twins.length > 0 && (
          <div className="panel rule" role="alert">
            <strong>{t('p8.dup.warn')}</strong>
            <ul style={{ margin: '.4rem 0 0', paddingLeft: '1.2rem' }}>{twins.slice(0, 3).map((x) => <li key={x.id}>{x.text} <small className="muted">({x.id})</small></li>)}</ul>
          </div>
        )}
        <Field as="textarea" rows="3" label={t('p5.q.question')} hint={t('p7.rich.hint')} value={q.text} error={err('text')} onChange={(e) => up('text', e.target.value)} />
        {/[`$]/.test(q.text) && <div className="panel"><small className="muted">{t('p7.rich.preview')}</small><div><RichText>{q.text}</RichText></div></div>}
        {q.type === 'mcq' && q.options.map((o, i) => (
          <Field key={i} label={`${t('p5.q.option')} ${'ABCD'[i]}`} value={o} error={i === 0 ? err('options') || err('duplicate') : undefined} onChange={(e) => up('options', q.options.map((x, j) => (j === i ? e.target.value : x)))} />
        ))}
        {q.type === 'mcq' ? (
          <>
            <Field as="select" label={t('p5.q.correct')} value={q.answer} error={err('answer')} onChange={(e) => up('answer', Number(e.target.value))}>{'ABCD'.split('').map((l, i) => <option key={l} value={i}>{l}</option>)}</Field>
            <Field as="textarea" rows="2" label={t('p5.q.expl')} value={q.explanation} onChange={(e) => up('explanation', e.target.value)} />
          </>
        ) : (
          <>
            <Field as="textarea" rows="4" label={t('p13.reference')} hint={t('p13.reference.hint')} value={q.reference} error={err('reference')} onChange={(e) => up('reference', e.target.value)} />
            <Field as="textarea" rows="4" label={t('p13.rubric')} hint={t('p13.rubric.hint')} value={q.rubric} error={err('rubric')} onChange={(e) => up('rubric', e.target.value)} />
          </>
        )}
        <div className="grid two">
          <Field as="select" label={t('p13.type')} hint={t(`p13.type.${q.type}.hint`)} value={q.type} error={err('type')} onChange={(e) => up('type', e.target.value)}>{TYPES.map((k) => <option key={k} value={k}>{t(`p13.type.${k}`)}</option>)}</Field>
          <Field as="select" label={t('p13.level')} hint={t('p13.level.hint')} value={q.level} error={err('level')} onChange={(e) => up('level', e.target.value)}>
            <option value="all">{t('p13.level.all')}</option>{LEVELS.map((k) => <option key={k} value={k}>{t(`p13.level.${k}`)}</option>)}
          </Field>
          <Field label={t('p5.q.subject')} value={q.subject} error={err('subject')} onChange={(e) => up('subject', e.target.value)} />
          <Field label={t('p5.q.topic')} value={q.topic} onChange={(e) => up('topic', e.target.value)} />
          <Field as="select" label={t('p5.q.diff')} value={q.difficulty} onChange={(e) => up('difficulty', e.target.value)}>{adm.DIFFS.map((d) => <option key={d}>{d}</option>)}</Field>
          <Field as="select" label={t('p5.q.lang')} value={q.lang} onChange={(e) => up('lang', e.target.value)}><option value="en">English</option><option value="bn">বাংলা</option></Field>
          <Field as="select" label={t('p15.q.expert')} hint={t('p15.q.expert.hint')} value={q.expertId || ''}
            onChange={(e) => { const x = experts.find((y) => y.id === e.target.value); setQ((p) => ({ ...p, expertId: x?.id || '', credit: x ? creditFor(x) : '' })); }}>
            <option value="">{t('p15.q.expert.none')}</option>
            {q.expertId && !experts.some((x) => x.id === q.expertId) && <option value={q.expertId}>{q.credit}</option>}
            {experts.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </Field>
          <Field label={t('p5.q.employer')} value={q.employer} onChange={(e) => up('employer', e.target.value)} />
          <Field label={t('p5.q.designation')} value={q.designation} onChange={(e) => up('designation', e.target.value)} />
          <Field type="number" label={t('p5.q.year')} value={q.year || ''} onChange={(e) => up('year', e.target.value)} />
          <Field label={t('p5.q.source')} value={q.source} onChange={(e) => up('source', e.target.value)} />
        </div>
        <fieldset className="field" style={{ border: 0, padding: 0 }}>
          <legend style={{ fontWeight: 600 }}>{t('p5.q.tracks')}</legend>
          <div className="checks">{adm.TRACKS.map((k) => (
            <label key={k}><input type="checkbox" checked={q.tracks.includes(k)} onChange={() => up('tracks', q.tracks.includes(k) ? q.tracks.filter((x) => x !== k) : [...q.tracks, k])} />{k.toUpperCase()}</label>
          ))}</div>
          {errs.includes('tracks') && <span className="err" role="alert">{t('p5.q.err.tracks')}</span>}
        </fieldset>
      </div>
    </Modal>
  );
}

function Importer({ bank, onClose, onDone, actor, t, toast }) {
  const [items, setItems] = useState(null);
  const [name, setName] = useState('');
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const ref = useRef();
  const onFile = async (e) => {
    const file = e.target.files[0]; if (!file) return;
    setName(file.name); setItems(null); setFailed(false);
    try {
      if (file.size > 5 * 1024 * 1024) throw new Error('too big');
      const rows = /\.xlsx$/i.test(file.name) ? await readXlsx(await file.arrayBuffer()) : adm.parseCsv(await file.text());
      setItems(adm.csvToQuestions(rows));
    } catch { setFailed(true); }
  };
  const [skip, setSkip] = useState(true);
  const valid = (items || []).filter((i) => !i.errors.length);
  // compare each row with the bank and with the rows above it
  const match = useMemo(() => createMatcher(bank), [bank]);
  const twins = new Set(valid.filter((i, n) => match(i.q).length || createMatcher(valid.slice(0, n).map((v) => ({ ...v.q, id: `row${v.row}` })))(i.q).length));
  const good = skip ? valid.filter((i) => !twins.has(i)) : valid;
  const bad = (items || []).filter((i) => i.errors.length);
  return (
    <Modal title={t('p5.q.import')} onClose={onClose}
      actions={<><Button variant="secondary" onClick={onClose}>{t('p4.cancel')}</Button>
        <Button loading={busy} disabled={!good.length} onClick={async () => { setBusy(true); const n = await adm.importQuestions(actor, good.map((g) => g.q)); toast(t('p5.q.imported', { n })); onDone(); }}>{t('p5.q.import.go', { n: good.length })}</Button></>}>
      <p className="muted">{t('p5.q.import.help')}</p>
      <div className="row"><Button variant="secondary" size="small" onClick={() => download(adm.CSV_SAMPLE, 'question-template.csv')}>{t('p5.q.template')}</Button>
        <input ref={ref} type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={onFile} aria-label={t('p5.q.choosefile')} /></div>
      {failed && <p className="err" role="alert">{t('p10.xlsx.err')}</p>}
      {items && (
        <div className="stack" style={{ marginTop: '1rem' }}>
          <p><b>{name}</b>: <Badge>{t('p5.q.valid', { n: good.length })}</Badge> {bad.length > 0 && <Badge tone="red">{t('p5.q.invalid', { n: bad.length })}</Badge>}</p>
          {twins.size > 0 && (
            <div className="panel rule">
              <p style={{ marginTop: 0 }}>{t('p8.dup.rows', { n: twins.size, rows: [...twins].slice(0, 10).map((i) => i.row).join(', ') })}</p>
              <label className="check"><input type="checkbox" checked={skip} onChange={(e) => setSkip(e.target.checked)} /><span>{t('p8.dup.skip')}</span></label>
            </div>
          )}
          {bad.slice(0, 8).map((b) => <p key={b.row} className="err">{t('p5.q.row', { n: b.row })}: {b.errors.map((k) => t(`p5.q.err.${k}`)).join(', ')}</p>)}
          {!items.length && <p className="err">{t('p5.q.empty')}</p>}
        </div>
      )}
    </Modal>
  );
}
