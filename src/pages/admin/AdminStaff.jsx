import { useCallback, useEffect, useState } from 'react';
import * as a2 from '../../api/admin2';
import { Badge, Button, Field, Loading, Modal } from '../../components/ui';
import { useToast } from '../../components/Toast';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../i18n';

export default function AdminStaff() {
  const { t } = useI18n();
  const { user: actor } = useAuth();
  const toast = useToast();
  const [rows, setRows] = useState(null);
  const [add, setAdd] = useState(null);
  const [errs, setErrs] = useState({});
  const load = useCallback(() => a2.listStaff().then(setRows), []);
  useEffect(() => { load(); }, [load]);
  if (!rows) return <Loading />;
  const run = async (id, patch) => {
    try { await a2.updateStaff(actor, id, patch); toast(t('p5.saved')); load(); }
    catch (e) { toast(t(`p5.staff.err.${e.code}`) === `p5.staff.err.${e.code}` ? e.message : t(`p5.staff.err.${e.code}`), 'error'); }
  };
  const create = async () => {
    setErrs({});
    try { await a2.addStaff(actor, add); toast(t('p5.saved')); setAdd(null); load(); }
    catch (e) { setErrs({ [e.code === 'exists' ? 'email' : e.message]: t(`p5.staff.err.${e.code === 'exists' ? 'exists' : e.message}`) }); }
  };
  return (
    <>
      <div className="row between"><h1>{t('p5.staff.h')}</h1><Button onClick={() => setAdd({ name: '', email: '', password: '', staffRole: 'editor' })}>{t('p5.staff.add')}</Button></div>
      <div className="panel rule"><b>{t('p5.role.admin')}:</b> {t('p5.staff.admin.p')}<br /><b>{t('p5.role.editor')}:</b> {t('p5.staff.editor.p')}</div>
      <div className="scroll-x"><table className="table">
        <thead><tr><th>{t('p5.users.name')}</th><th>{t('p5.staff.role')}</th><th>{t('p5.status')}</th><th /></tr></thead>
        <tbody>{rows.map((u) => {
          const self = u.id === actor.id;
          return (
            <tr key={u.id}><td>{u.name} {self && <Badge>{t('p5.staff.you')}</Badge>}<br /><small className="muted">{u.contact}</small></td>
              <td><Field as="select" aria-label={t('p5.staff.role')} disabled={self} value={u.staffRole || 'admin'} onChange={(e) => run(u.id, { staffRole: e.target.value })}><option value="admin">{t('p5.role.admin')}</option><option value="editor">{t('p5.role.editor')}</option></Field></td>
              <td><Badge tone={u.suspended ? 'red' : ''}>{t(u.suspended ? 'p5.staff.inactive' : 'p5.st.active')}</Badge></td>
              <td>{!self && <Button size="small" variant="secondary" onClick={() => run(u.id, { suspended: !u.suspended })}>{t(u.suspended ? 'p5.reactivate' : 'p5.staff.deactivate')}</Button>}</td></tr>);
        })}</tbody></table></div>
      {add && <Modal title={t('p5.staff.add')} onClose={() => setAdd(null)} actions={<><Button variant="secondary" onClick={() => setAdd(null)}>{t('p4.cancel')}</Button><Button onClick={create}>{t('p5.save')}</Button></>}>
        <Field label={t('p5.users.name')} value={add.name} onChange={(e) => setAdd({ ...add, name: e.target.value })} />
        <Field label="Email" type="email" value={add.email} error={errs.email} onChange={(e) => setAdd({ ...add, email: e.target.value })} />
        <Field label={t('auth.password')} type="password" hint={t('p5.staff.pw.hint')} value={add.password} error={errs.password} onChange={(e) => setAdd({ ...add, password: e.target.value })} />
        <Field as="select" label={t('p5.staff.role')} value={add.staffRole} onChange={(e) => setAdd({ ...add, staffRole: e.target.value })}><option value="editor">{t('p5.role.editor')}</option><option value="admin">{t('p5.role.admin')}</option></Field>
      </Modal>}
    </>
  );
}
