import { useCallback, useEffect, useState } from 'react';
import * as a2 from '../../api/admin2';
import { Badge, Button, Field, Loading, Modal } from '../../components/ui';
import { useToast } from '../../components/Toast';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../i18n';

const TABS = ['majors', 'employers', 'subjects'];

export default function AdminCatalog() {
  const { t } = useI18n();
  const { user: actor } = useAuth();
  const toast = useToast();
  const [cat, setCat] = useState(null);
  const [tab, setTab] = useState('majors');
  const [open, setOpen] = useState({}); // expanded employer/subject ids
  const [m, setM] = useState(null); // { kind, parentId, item }
  const load = useCallback(() => a2.listCatalog().then(setCat), []);
  useEffect(() => { load(); }, [load]);
  if (!cat) return <Loading />;
  const toggle = async (kind, parentId, it) => { await a2.setCatalogActive(actor, kind, parentId, it.id, !it.active); toast(t(it.active ? 'p5.cat.archived' : 'p5.cat.restored')); load(); };

  const Row = ({ kind, parentId, it, extra, children }) => (
    <div className="panel row between" style={{ padding: '.7rem 1rem', opacity: it.active ? 1 : 0.6 }}>
      <div><b>{it.en}</b> <span className="muted">{it.bn}</span> {extra} {!it.active && <Badge tone="red">{t('p5.q.st.archived')}</Badge>}</div>
      <div className="row">
        {children}
        <Button size="small" variant="ghost" onClick={() => setM({ kind, parentId, item: { ...it } })}>{t('p5.edit')}</Button>
        <Button size="small" variant="secondary" onClick={() => toggle(kind, parentId, it)}>{t(it.active ? 'p5.q.archive' : 'p5.restore')}</Button>
      </div>
    </div>
  );
  const add = (kind, parentId) => <Button size="small" onClick={() => setM({ kind, parentId, item: { en: '', bn: '', ...(kind === 'employer' || kind === 'designation' ? { track: 'bcs' } : {}) } })}>{t('p5.cat.add')}</Button>;

  return (
    <>
      <h1>{t('p5.cat.h')}</h1>
      <p className="muted">{t('p5.cat.note')}</p>
      <div className="row" role="tablist">{TABS.map((k) => <button key={k} role="tab" aria-selected={tab === k} className={`btn small ${tab === k ? '' : 'secondary'}`} onClick={() => setTab(k)}>{t(`p5.cat.tab.${k}`)}</button>)}</div>

      {tab === 'majors' && <div className="stack"><div>{add('major')}</div>{cat.majors.map((x) => <Row key={x.id} kind="major" it={x} />)}</div>}

      {tab === 'employers' && (
        <div className="stack"><div>{add('employer')}</div>
          {cat.employers.map((e) => (
            <div key={e.id} className="stack" style={{ gap: '.4rem' }}>
              <Row kind="employer" it={e} extra={<Badge>{e.track}</Badge>}>
                <Button size="small" variant="ghost" onClick={() => setOpen({ ...open, [e.id]: !open[e.id] })} aria-expanded={!!open[e.id]}>{t('p5.cat.designations', { n: e.designations.length })}</Button>
              </Row>
              {open[e.id] && (
                <div className="stack" style={{ marginInlineStart: '1.5rem', gap: '.4rem' }}>
                  {e.designations.map((d) => <Row key={d.id} kind="designation" parentId={e.id} it={d} extra={<Badge>{d.track}</Badge>} />)}
                  <div>{add('designation', e.id)}</div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'subjects' && (
        <div className="stack"><div>{add('subject')}</div>
          {cat.subjects.map((s) => (
            <div key={s.id} className="stack" style={{ gap: '.4rem' }}>
              <Row kind="subject" it={s}>
                <Button size="small" variant="ghost" onClick={() => setOpen({ ...open, [s.id]: !open[s.id] })} aria-expanded={!!open[s.id]}>{t('p5.cat.topics', { n: s.topics.length })}</Button>
              </Row>
              {open[s.id] && (
                <div className="stack" style={{ marginInlineStart: '1.5rem', gap: '.4rem' }}>
                  {s.topics.map((x) => <Row key={x.id} kind="topic" parentId={s.id} it={x} />)}
                  <div>{add('topic', s.id)}</div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      {m && <ItemModal {...{ m, t, onClose: () => setM(null), onSaved: () => { setM(null); toast(t('p5.saved')); load(); }, actor }} />}
    </>
  );
}

function ItemModal({ m, t, onClose, onSaved, actor }) {
  const [it, setIt] = useState(m.item);
  const [err, setErr] = useState('');
  const hasTrack = m.kind === 'employer' || m.kind === 'designation';
  const save = async () => {
    try { await a2.upsertCatalogItem(actor, m.kind, m.parentId, it); onSaved(); }
    catch (e) { setErr(t(e.code === 'duplicate' ? 'p5.cat.dup' : 'p5.cat.err.name')); }
  };
  return (
    <Modal title={t(it.id ? 'p5.cat.edit' : 'p5.cat.add') + ': ' + t(`p5.cat.kind.${m.kind}`)} onClose={onClose}
      actions={<><Button variant="secondary" onClick={onClose}>{t('p4.cancel')}</Button><Button onClick={save}>{t('p5.save')}</Button></>}>
      <Field label={t('p5.cat.en')} value={it.en} error={err} onChange={(e) => setIt({ ...it, en: e.target.value })} />
      <Field label={t('p5.cat.bn')} value={it.bn} onChange={(e) => setIt({ ...it, bn: e.target.value })} />
      {hasTrack && <Field as="select" label={t('p5.cat.track')} hint={t('p5.cat.track.hint')} value={it.track} onChange={(e) => setIt({ ...it, track: e.target.value })}><option value="bcs">BCS</option><option value="bank">Bank / SOE</option><option value="tech">Tech</option></Field>}
    </Modal>
  );
}
