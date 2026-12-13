import { useCallback, useEffect, useState } from 'react';
import * as a2 from '../../api/admin2';
import { Badge, Button, EmptyState, Field, Loading, Modal } from '../../components/ui';
import { useToast } from '../../components/Toast';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../i18n';

export default function AdminInterviews() {
  const { t } = useI18n();
  const { user: actor } = useAuth();
  const toast = useToast();
  const [rows, setRows] = useState(null);
  const [tab, setTab] = useState('attention');
  const [view, setView] = useState(null);
  const [note, setNote] = useState('');
  const load = useCallback(() => a2.listInterviewReviews().then(setRows), []);
  useEffect(() => { load(); }, [load]);
  if (!rows) return <Loading />;
  const needs = (r) => r.flags.length > 0 && !r.review;
  const shown = rows.filter((r) => (tab === 'attention' ? needs(r) : tab === 'reviewed' ? !!r.review : true));
  const count = (k) => rows.filter((r) => (k === 'attention' ? needs(r) : k === 'reviewed' ? !!r.review : true)).length;
  const decide = async (status) => { await a2.reviewInterview(actor, view.id, status, note); toast(t('p5.saved')); setView(null); setNote(''); load(); };
  return (
    <>
      <h1>{t('p5.int.h')}</h1>
      <p className="muted">{t('p5.int.note')}</p>
      <div className="row" role="tablist">{['attention', 'reviewed', 'all'].map((k) => <button key={k} role="tab" aria-selected={tab === k} className={`btn small ${tab === k ? '' : 'secondary'}`} onClick={() => setTab(k)}>{t(`p5.int.tab.${k}`)} ({count(k)})</button>)}</div>
      {!shown.length ? <EmptyState title={t('p5.int.empty')} /> : (
        <div className="scroll-x"><table className="table">
          <thead><tr><th>{t('p5.users.name')}</th><th>{t('p5.int.role')}</th><th>{t('p5.int.score')}</th><th>{t('p5.int.rating')}</th><th>{t('p5.int.flags')}</th><th>{t('p5.when')}</th><th /></tr></thead>
          <tbody>{shown.map((r) => (
            <tr key={r.id}><td>{r.userName} {r.demo && <Badge tone="amber">{t('p7.demo')}</Badge>}</td><td>{r.designation || '-'}<br /><small className="muted">{String(r.track || '').toUpperCase()} · {r.lang === 'bn' ? 'বাংলা' : 'EN'}</small></td>
              <td><b>{r.overall}</b>/100</td><td>{r.rating ? `${r.rating}/5` : '-'}</td>
              <td className="row" style={{ gap: '.3rem' }}>{r.flags.length ? r.flags.map((k) => <Badge key={k} tone="red">{t(`p5.int.flag.${k}`)}</Badge>) : <span className="muted">-</span>}</td>
              <td>{new Date(r.createdAt).toLocaleDateString()}</td>
              <td className="row">{r.review && <Badge tone={r.review.status === 'escalated' ? 'red' : ''}>{t(`p5.int.st.${r.review.status}`)}</Badge>}<Button size="small" variant="secondary" onClick={() => { setView(r); setNote(r.review?.note || ''); }}>{t('p5.int.review')}</Button></td></tr>))}
          </tbody></table></div>
      )}
      {view && (
        <Modal title={`${view.userName} · ${view.designation || ''}`} onClose={() => setView(null)}
          actions={<><Button variant="secondary" onClick={() => setView(null)}>{t('p4.close')}</Button>
            <Button variant="secondary" onClick={() => decide('ok')}>{t('p5.int.markok')}</Button>
            <Button disabled={!note.trim()} onClick={() => decide('escalated')}>{t('p5.int.escalate')}</Button></>}>
          {view.flag && <p className="panel" style={{ borderColor: 'var(--red)' }}><b>{t('p17.flag.admin')}</b> {view.flag.note}</p>}
          <p>{t('p5.int.score')}: <b>{view.overall}</b>/100 · {t('p5.int.rating')}: {view.rating ? `${view.rating}/5` : '-'}</p>
          {view.delivery && <p className="muted">{t('p5.int.delivery', { w: view.delivery.wpm ?? '-', f: view.delivery.fillers ?? '-', a: view.delivery.alerts ?? '-' })}</p>}
          <div className="stack">{view.answers.map((a, i) => (
            <div key={i} className="panel rule"><b>{a.question?.text}</b>
              <div className="row"><Badge tone={a.scores.verdict === 'weak' || a.scores.verdict === 'skipped' ? 'red' : ''}>{a.scores.verdict}</Badge><span>{a.scores.overall}/100</span></div>
              {(a.text || a.transcript) && <p className="muted">“{a.text || a.transcript}”</p>}</div>))}</div>
          <Field as="textarea" rows="3" label={t('p5.int.note.l')} hint={t('p5.int.note.hint')} value={note} onChange={(e) => setNote(e.target.value)} />
        </Modal>
      )}
    </>
  );
}
