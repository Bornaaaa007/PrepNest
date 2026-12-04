import { useCallback, useEffect, useState } from 'react';
import * as pc from '../../api/profilecfg';
import { employers, majors } from '../../data/catalog';
import { Badge, Button, Field, Loading, Modal } from '../../components/ui';
import { useToast } from '../../components/Toast';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../i18n';

const blankRole = () => ({ en: '', bn: '', designation: '', fields: [], skills: [] });

export default function AdminRoles() {
  const { t, tr } = useI18n();
  const { user: actor } = useAuth();
  const toast = useToast();
  const [cfg, setCfg] = useState(null);
  const [tab, setTab] = useState('roles');
  const [m, setM] = useState(null); // { kind: 'role' | 'skill', item, errs }
  const load = useCallback(() => pc.listProfileConfig().then(setCfg), []);
  useEffect(() => { load(); }, [load]);
  if (!cfg) return <Loading />;
  const designations = employers.find((e) => e.id === 'tech')?.designations || [];
  const skillName = (id) => { const s = cfg.skills.find((x) => x.id === id); return s ? tr(s) : id; };
  const say = (e) => toast(t(`p16.err.${e.code}`) === `p16.err.${e.code}` ? e.message : t(`p16.err.${e.code}`), 'error');
  const run = async (fn) => { try { await fn(); load(); return true; } catch (e) { say(e); return false; } };
  const save = async () => {
    const ok = await run(() => (m.kind === 'role' ? pc.saveRole(actor, m.item) : pc.saveSkill(actor, m.item)));
    if (ok) { toast(t('p5.saved')); setM(null); }
  };
  const toggleIn = (key, id) => setM((p) => ({ ...p, item: { ...p.item, [key]: p.item[key].includes(id) ? p.item[key].filter((x) => x !== id) : [...p.item[key], id] } }));
  const up = (k) => (e) => setM((p) => ({ ...p, item: { ...p.item, [k]: e.target.value } }));

  const Row = ({ kind, it, detail }) => (
    <div className="panel row between" style={{ padding: '.7rem 1rem', opacity: it.active ? 1 : 0.6 }}>
      <div><b>{it.en}</b> <span className="muted">{it.bn}</span> {!it.active && <Badge tone="red">{t('p5.q.st.archived')}</Badge>}{detail}</div>
      <div className="row">
        <Button size="small" variant="ghost" onClick={() => setM({ kind, item: structuredClone(it) })}>{t('p5.edit')}</Button>
        <Button size="small" variant="secondary" onClick={async () => { if (await run(() => (kind === 'role' ? pc.setRoleActive : pc.setSkillActive)(actor, it.id, !it.active))) toast(t('p5.saved')); }}>{t(it.active ? 'p5.q.archive' : 'p5.restore')}</Button>
      </div>
    </div>
  );

  return (
    <>
      <div className="row between">
        <h1>{t('p16.h')}</h1>
        <div className="row">
          <Button variant="ghost" onClick={async () => { await pc.resetProfileConfig(actor); toast(t('p5.saved')); load(); }}>{t('p16.reset')}</Button>
          <Button onClick={() => setM({ kind: tab === 'roles' ? 'role' : 'skill', item: tab === 'roles' ? blankRole() : { en: '', bn: '' } })}>{t(tab === 'roles' ? 'p16.role.add' : 'p16.skill.add')}</Button>
        </div>
      </div>
      <p className="muted">{t('p16.note')}</p>
      <div className="row" role="tablist">{['roles', 'skills'].map((k) => <button key={k} role="tab" aria-selected={tab === k} className={`btn small ${tab === k ? '' : 'secondary'}`} onClick={() => setTab(k)}>{t(`p16.tab.${k}`)}</button>)}</div>

      {tab === 'roles' && cfg.roles.map((r) => (
        <Row key={r.id} kind="role" it={r} detail={<small className="muted" style={{ display: 'block' }}>
          {t('p16.fields')}: {r.fields.map((id) => { const f = majors.find((x) => x.id === id); return f ? tr(f) : id; }).join(', ')}<br />
          {t('p16.skills')}: {r.skills.map(skillName).join(', ')}
        </small>} />
      ))}
      {tab === 'skills' && cfg.skills.map((s) => (
        <Row key={s.id} kind="skill" it={s} detail={<small className="muted"> · {t('p16.usedby', { n: cfg.roles.filter((r) => r.skills.includes(s.id)).length })}</small>} />
      ))}

      {m && (
        <Modal title={t(m.kind === 'role' ? (m.item.id ? 'p16.role.edit' : 'p16.role.add') : (m.item.id ? 'p16.skill.edit' : 'p16.skill.add'))} onClose={() => setM(null)}
          actions={<><Button variant="secondary" onClick={() => setM(null)}>{t('p4.cancel')}</Button><Button onClick={save}>{t('p5.save')}</Button></>}>
          <div className="wide-form stack">
            <Field label={t('p16.name.en')} value={m.item.en} onChange={up('en')} />
            <Field label={t('p16.name.bn')} value={m.item.bn} onChange={up('bn')} />
            {m.kind === 'role' && (
              <>
                <Field as="select" label={t('p16.designation')} hint={t('p16.designation.hint')} value={m.item.designation} onChange={up('designation')}>
                  <option value="">{t('p16.choose')}</option>{designations.map((d) => <option key={d.id} value={d.id}>{tr(d)}</option>)}
                </Field>
                <fieldset className="field" style={{ border: 0, padding: 0 }}>
                  <legend style={{ fontWeight: 600 }}>{t('p16.fields')}</legend>
                  <div className="checks">{majors.map((f) => <label key={f.id}><input type="checkbox" checked={m.item.fields.includes(f.id)} onChange={() => toggleIn('fields', f.id)} />{tr(f)}</label>)}</div>
                </fieldset>
                <fieldset className="field" style={{ border: 0, padding: 0 }}>
                  <legend style={{ fontWeight: 600 }}>{t('p16.skills')} ({t('p16.min', { n: pc.MIN_SKILLS })})</legend>
                  <div className="checks">{cfg.skills.filter((s) => s.active).map((s) => <label key={s.id}><input type="checkbox" checked={m.item.skills.includes(s.id)} onChange={() => toggleIn('skills', s.id)} />{tr(s)}</label>)}</div>
                </fieldset>
              </>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
