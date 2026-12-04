import { useEffect, useState } from 'react';
import * as bankApi from '../../api/bank';
import { Badge, Button, Field, Loading, Modal } from '../../components/ui';
import { useToast } from '../../components/Toast';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../i18n';

const GROUPS = ['tech', 'common']; // BCS and bank groups are retired (alignment slice 7)
const blank = () => ({ id: '', kind: 'tech', en: '', bn: '', model: { en: '', bn: '' }, keys: { en: [], bn: [] } });

export default function AdminInterviewBank() {
  const { t, msg, lang } = useI18n();
  const { user: actor } = useAuth();
  const toast = useToast();
  const [bank, setBank] = useState(null);
  const [group, setGroup] = useState('tech');
  const [edit, setEdit] = useState(null);
  useEffect(() => { bankApi.getBank().then(setBank); }, []);
  if (!bank) return <Loading />;

  const list = group === 'common' ? Object.values(bank.common) : bank.technical[group];
  const active = list.filter((q) => !q.archived).length;
  const archive = async (q) => {
    try { setBank(await bankApi.setIvArchived(actor, group, q.id, !q.archived)); toast(t('p10.iv.saved')); } catch (e) { toast(msg(e.message), 'error'); }
  };

  return (
    <>
      <div className="row between">
        <h1>{t('p10.iv.h')}</h1>
        {group !== 'common' && <Button onClick={() => setEdit(blank())}>{t('p10.iv.add')}</Button>}
      </div>
      <p className="muted">{t('p10.iv.p')}</p>
      <div className="row" role="tablist">
        {GROUPS.map((g) => <button key={g} role="tab" aria-selected={group === g} className={`btn small ${group === g ? '' : 'secondary'}`} onClick={() => setGroup(g)}>{g === 'common' ? t('p10.iv.common') : g.toUpperCase()}</button>)}
      </div>
      {group !== 'common' && active < 3 && <p className="panel rule">{t('p10.iv.few')}</p>}
      <div className="stack">
        {list.map((q) => (
          <div className="panel" key={q.id}>
            <div className="row between">
              <Badge tone={q.archived ? 'red' : ''}>{q.archived ? t('p10.iv.archived') : t(`p10.iv.kind.${q.kind}`)}</Badge>
              <div className="row">
                <Button size="small" variant="secondary" onClick={() => setEdit(structuredClone(q))}>{t('p10.iv.edit')}</Button>
                {group !== 'common' && <Button size="small" variant="ghost" onClick={() => archive(q)}>{t(q.archived ? 'p10.iv.restore' : 'p10.iv.archive')}</Button>}
              </div>
            </div>
            <p style={{ fontWeight: 600 }}>{lang === 'bn' ? q.bn : q.en}</p>
            <p className="muted" style={{ marginBottom: 0 }}>{t('p10.iv.keys')}: {q.keys.en.join(', ')}</p>
          </div>
        ))}
      </div>
      {edit && <Editor initial={edit} t={t} onClose={() => setEdit(null)}
        onSave={async (q) => { setBank(await bankApi.saveIv(actor, group, q)); setEdit(null); toast(t('p10.iv.saved')); }} />}
    </>
  );
}

function Editor({ initial, t, onSave, onClose }) {
  const [q, setQ] = useState(initial);
  const [keys, setKeys] = useState({ en: initial.keys.en.join(', '), bn: (initial.keys.bn || []).join(', ') });
  const [errs, setErrs] = useState([]);
  const err = (k) => (errs.includes(k) ? t(k === 'keys' ? 'p10.iv.err.keys' : 'err.required') : undefined);
  const save = () => {
    const next = { ...q, keys: { en: bankApi.parseKeys(keys.en), bn: bankApi.parseKeys(keys.bn) } };
    const found = bankApi.validateIv(next);
    setErrs(found);
    if (!found.length) onSave(next);
  };
  return (
    <Modal title={t(initial.id ? 'p10.iv.edit' : 'p10.iv.add')} onClose={onClose}
      actions={<><Button variant="secondary" onClick={onClose}>{t('p4.cancel')}</Button><Button onClick={save}>{t('p10.iv.save')}</Button></>}>
      <div className="modal-scroll">
        {initial.kind !== 'cv' && (initial.id ? initial.kind === 'tech' : true) && (
          <Field as="select" label={t('p17.iv.level')} hint={t('p17.iv.level.hint')} value={q.level || 'all'} onChange={(e) => { const { level, ...rest } = q; setQ(e.target.value === 'all' ? rest : { ...rest, level: e.target.value }); }}>
            <option value="all">{t('p17.iv.level.all')}</option>
            {['fresher', 'junior', 'mid'].map((l) => <option key={l} value={l}>{t(`p11.lv.${l}`)}</option>)}
          </Field>
        )}
        <Field as="textarea" rows={2} label={t('p10.iv.en')} value={q.en} onChange={(e) => setQ({ ...q, en: e.target.value })} error={err('en')} />
        <Field as="textarea" rows={2} label={t('p10.iv.bn')} value={q.bn} onChange={(e) => setQ({ ...q, bn: e.target.value })} error={err('bn')} />
        <Field as="textarea" rows={3} label={t('p10.iv.modelEn')} value={q.model.en} onChange={(e) => setQ({ ...q, model: { ...q.model, en: e.target.value } })} error={err('modelEn')} />
        <Field as="textarea" rows={3} label={t('p10.iv.modelBn')} value={q.model.bn} onChange={(e) => setQ({ ...q, model: { ...q.model, bn: e.target.value } })} error={err('modelBn')} />
        <Field as="textarea" rows={2} label={t('p10.iv.keysEn')} hint={t('p10.iv.keys.hint')} value={keys.en} onChange={(e) => setKeys({ ...keys, en: e.target.value })} error={err('keys')} />
        <Field as="textarea" rows={2} label={t('p10.iv.keysBn')} value={keys.bn} onChange={(e) => setKeys({ ...keys, bn: e.target.value })} />
      </div>
    </Modal>
  );
}
