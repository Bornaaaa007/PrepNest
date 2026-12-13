import { useCallback, useEffect, useState } from 'react';
import * as adm from '../../api/admin';
import { Badge, Button, EmptyState, Field, Loading, Modal } from '../../components/ui';
import { useToast } from '../../components/Toast';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../i18n';
import RichText from '../../components/RichText';

const TONE = { open: 'amber', resolved: '', dismissed: '' };

export default function AdminFlags() {
  const { t } = useI18n();
  const { user: actor } = useAuth();
  const toast = useToast();
  const [rows, setRows] = useState(null);
  const [tab, setTab] = useState('open');
  const [act, setAct] = useState(null); // { flag, status, note }
  const load = useCallback(() => adm.listFlags().then(setRows), []);
  useEffect(() => { load(); }, [load]);
  if (!rows) return <Loading />;
  const shown = rows.filter((r) => (tab === 'open' ? r.status === 'open' : r.status !== 'open'));
  const done = async () => { await adm.resolveFlag(actor, act.flag.key, act.status, act.note); toast(t('p5.flag.done')); setAct(null); load(); };
  return (
    <>
      <h1>{t('p5.flag.h')}</h1>
      <div className="row" role="tablist">
        {['open', 'closed'].map((k) => <button key={k} role="tab" aria-selected={tab === k} className={`btn small ${tab === k ? '' : 'secondary'}`} onClick={() => setTab(k)}>{t(`p5.flag.tab.${k}`)} ({rows.filter((r) => (k === 'open') === (r.status === 'open')).length})</button>)}
      </div>
      {!shown.length ? <EmptyState title={t('p5.flag.empty')} /> : shown.map((f) => (
        <article key={f.key} className="panel rule stack">
          <div className="row between">
            <div className="row"><Badge tone={TONE[f.status]}>{t(`p5.flag.st.${f.status}`)}</Badge><Badge tone="red">{t(`p5.flag.reason.${f.reason}`) === `p5.flag.reason.${f.reason}` ? f.reason : t(`p5.flag.reason.${f.reason}`)}</Badge>{f.demo && <Badge tone="amber">{t('p7.demo')}</Badge>}</div>
            <small className="muted">{f.userName} · {new Date(f.at).toLocaleString()}</small>
          </div>
          {f.question ? (
            <>
              <p><b><RichText>{f.question.text}</RichText></b></p>
              {f.question.reference && !f.question.options?.length && <p style={{ margin: 0 }}><RichText>{f.question.reference}</RichText></p>}
              <ol className="opt-list" type="A">{(f.question.options || []).map((o, i) => <li key={i} className={i === f.question.answer ? 'ok' : ''}><RichText>{o}</RichText></li>)}</ol>
              <small className="muted">{f.question.subject} · {f.question.topic} · {f.qid}</small>
            </>
          ) : <p className="muted">{t('p5.flag.missingq', { id: f.qid })}</p>}
          {f.note && <p>{t('p5.flag.note')}: “{f.note}”</p>}
          {f.resolution && <p className="muted">{t('p5.flag.resolution')}: {f.resolution}</p>}
          {f.status === 'open' && (
            <div className="row">
              {f.question && <Button size="small" to={`/admin/questions?edit=${f.qid}`}>{t('p5.flag.fix')}</Button>}
              <Button size="small" variant="secondary" onClick={() => setAct({ flag: f, status: 'resolved', note: '' })}>{t('p5.flag.resolve')}</Button>
              <Button size="small" variant="ghost" onClick={() => setAct({ flag: f, status: 'dismissed', note: '' })}>{t('p5.flag.dismiss')}</Button>
            </div>
          )}
        </article>
      ))}
      {act && (
        <Modal title={t(act.status === 'resolved' ? 'p5.flag.resolve' : 'p5.flag.dismiss')} onClose={() => setAct(null)}
          actions={<><Button variant="secondary" onClick={() => setAct(null)}>{t('p4.cancel')}</Button><Button onClick={done}>{t('p4.confirm')}</Button></>}>
          <Field as="textarea" rows="3" label={t('p5.flag.resolution')} hint={t('p5.flag.resolution.hint')} value={act.note} onChange={(e) => setAct({ ...act, note: e.target.value })} />
        </Modal>
      )}
    </>
  );
}
