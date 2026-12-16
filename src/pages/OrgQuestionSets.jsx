import { useEffect, useMemo, useState } from 'react';
import { listResults } from '../api';
import { listInterviews } from '../api/part3';
import { deleteOrgSet, listOrgSets, questionStats, saveOrgSet } from '../api/orgsets';
import { Badge, Button, EmptyState, Field, Modal } from '../components/ui';
import { useToast } from '../components/Toast';
import { useOrgT } from '../i18n/orgsets';
import { downloadCsv } from '../utils/csv';
import { MCQ_COLUMNS, INTERVIEW_COLUMNS, parseCsvText, templateRows, validateSheet } from '../utils/orgsetsParse';
import { readXlsx } from '../utils/xlsx';

const MAX_BYTES = 2 * 1024 * 1024;
const dateOf = (ts) => new Date(ts).toLocaleDateString();

/** Org portal tab: download the template, upload, check every row, preview, save, list, delete. Also the "Your questions" panel. */
export default function OrgQuestionSets({ user, students }) {
  const ot = useOrgT();
  const toast = useToast();
  const [sets, setSets] = useState(() => listOrgSets(user.id));
  const [draft, setDraft] = useState(null); // { fileName, kind, rows, valid, invalid } after an upload
  const [name, setName] = useState('');
  const [err, setErr] = useState('');
  const [del, setDel] = useState(null);
  const [stats, setStats] = useState(null);
  const reload = () => setSets(listOrgSets(user.id));

  // Head view: how the students did on this organization's questions (real students only).
  const studentIds = useMemo(() => (students || []).filter((s) => !s.demo).map((s) => s.id).join(','), [students]);
  useEffect(() => {
    let live = true;
    (async () => {
      const ids = studentIds ? studentIds.split(',') : [];
      const results = (await Promise.all(ids.map((id) => listResults(id)))).flat();
      const interviews = (await Promise.all(ids.map((id) => listInterviews(id)))).flat();
      if (live) setStats(questionStats(user.id, { results, interviews }));
    })();
    return () => { live = false; };
  }, [studentIds, user.id, sets]);

  const pick = async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    setErr(''); setDraft(null);
    if (!f) return;
    if (f.size > MAX_BYTES) { setErr(ot('tooBig')); return; }
    try {
      const rows = /\.xlsx$/i.test(f.name) ? await readXlsx(await f.arrayBuffer()) : parseCsvText(await f.text());
      const res = validateSheet(rows.filter((r) => r.some((c) => String(c).trim())));
      if (res.fatal) { setErr(res.fatal); return; }
      setDraft({ ...res, fileName: f.name }); setName(f.name.replace(/\.[^.]+$/, ''));
    } catch { setErr(ot('readErr')); }
  };

  const save = () => {
    const ok = draft.rows.filter((r) => !r.errors.length);
    saveOrgSet(user.id, { name: name.trim(), kind: draft.kind, fileName: draft.fileName, rows: ok });
    toast(ot('saved', { n: ok.length }));
    setDraft(null); reload();
  };

  const bad = draft?.rows.filter((r) => r.errors.length) || [];
  const shown = draft?.rows.filter((r) => !r.errors.length).slice(0, 5) || [];
  return (
    <>
      <div className="panel stack">
        <h3 style={{ margin: 0 }}>{ot('h')}</h3>
        <p className="muted" style={{ margin: 0 }}>{ot('intro')}</p>
        <p className="muted" style={{ margin: 0 }}>{ot('help')}</p>
        <div className="row">
          <Button variant="secondary" size="small" onClick={() => downloadCsv(templateRows('interview'), 'prepnest_interview_template.csv')}>{ot('tplInt')}</Button>
          <Button variant="secondary" size="small" onClick={() => downloadCsv(templateRows('interview', true), 'prepnest_interview_sample.csv')}>{ot('sampleInt')}</Button>
          <Button variant="secondary" size="small" onClick={() => downloadCsv(templateRows('mcq'), 'prepnest_mcq_template.csv')}>{ot('tplMcq')}</Button>
          <Button variant="secondary" size="small" onClick={() => downloadCsv(templateRows('mcq', true), 'prepnest_mcq_sample.csv')}>{ot('sampleMcq')}</Button>
        </div>
        <Field label={ot('upload')} type="file" accept=".csv,.xlsx,text/csv" onChange={pick} />
        {err && <p role="alert" style={{ color: 'var(--red)', fontWeight: 600, margin: 0 }}>{err}</p>}
      </div>

      {draft && (
        <div className="panel stack">
          <div className="row between">
            <h3 style={{ margin: 0 }}>{ot('preview')}: {draft.fileName}</h3>
            <Badge tone={draft.invalid ? 'amber' : ''}>{ot(draft.kind === 'mcq' ? 'kindMcq' : 'kindInt')} · {ot('rows', { ok: draft.valid, bad: draft.invalid })}</Badge>
          </div>
          {bad.length > 0 && (
            <div role="alert" className="stack" style={{ gap: '.2rem' }}>
              {bad.slice(0, 50).map((r) => <div key={r.row} style={{ color: 'var(--red)' }}><b>{ot('rowN', { n: r.row })}:</b> {r.errors.join('; ')}</div>)}
              {bad.length > 50 && <div className="muted">+{bad.length - 50}</div>}
              <p className="muted" style={{ margin: 0 }}>{ot('skipNote')}</p>
            </div>
          )}
          {shown.length > 0 && (
            <div className="scroll-x"><table className="table">
              <thead><tr><th>#</th><th>{ot('question')}</th>{draft.kind === 'interview' ? <><th>{INTERVIEW_COLUMNS[3]}</th><th>{INTERVIEW_COLUMNS[6]}</th></> : <><th>{MCQ_COLUMNS[5]}</th></>}</tr></thead>
              <tbody>{shown.map((r) => (
                <tr key={r.row}><td>{r.row}</td><td>{r.data.en || r.data.text}</td>
                  {draft.kind === 'interview' ? <><td>{r.data.level}</td><td className="muted">{r.data.keywords.core_keywords}</td></> : <td>{'ABCD'[r.data.answer]}</td>}</tr>
              ))}</tbody>
            </table></div>
          )}
          <Field label={ot('setName')} value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
          <div className="row">
            <Button disabled={!draft.valid} onClick={save}>{ot('save', { n: draft.valid })}</Button>
            <Button variant="ghost" onClick={() => setDraft(null)}>{ot('cancel')}</Button>
          </div>
        </div>
      )}

      {sets.length === 0 ? <EmptyState title={ot('none')} text="" /> : (
        <div className="scroll-x"><table className="table">
          <thead><tr><th>{ot('setName')}</th><th /><th>{ot('count', { n: '' })}</th><th>{ot('added')}</th><th /></tr></thead>
          <tbody>{sets.map((s) => (
            <tr key={s.id}><td>{s.name}</td><td><Badge>{ot(s.kind === 'mcq' ? 'kindMcq' : 'kindInt')}</Badge></td><td>{s.questions.length}</td><td>{dateOf(s.createdAt)}</td>
              <td><Button size="small" variant="ghost" onClick={() => setDel(s)}>{ot('del')}</Button></td></tr>
          ))}</tbody>
        </table></div>
      )}

      {stats && stats.length > 0 && (
        <div className="panel stack">
          <h3 style={{ margin: 0 }}>{ot('yourQ')}</h3>
          <p className="muted" style={{ margin: 0 }}>{ot('yourQp')}</p>
          <div className="scroll-x"><table className="table">
            <thead><tr><th>{ot('question')}</th><th>{ot('asked')}</th><th>{ot('result')}</th></tr></thead>
            <tbody>{stats.map(({ q, kind, asked, pct, avg }) => (
              <tr key={q.id}><td>{q.en || q.text}</td><td>{asked}</td>
                <td>{asked === 0 ? <span className="muted">{ot('noData')}</span> : kind === 'mcq' ? ot('correct', { n: pct }) : ot('avg', { n: avg })}</td></tr>
            ))}</tbody>
          </table></div>
        </div>
      )}

      {del && (
        <Modal title={ot('del')} onClose={() => setDel(null)}
          actions={<><Button variant="ghost" onClick={() => setDel(null)}>{ot('cancel')}</Button><Button onClick={() => { deleteOrgSet(user.id, del.id); setDel(null); reload(); }}>{ot('del')}</Button></>}>
          <p>{ot('delQ')}</p>
        </Modal>
      )}
    </>
  );
}
