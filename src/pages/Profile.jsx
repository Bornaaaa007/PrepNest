import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as api from '../api';
import { Badge, Button, Field, Modal } from '../components/ui';
import { useToast } from '../components/Toast';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';
import { findRole, findSkill } from '../data/profile';
import { findMajor } from '../data/catalog';
import { isStudent } from '../api/viva';

export default function Profile() {
  const { t, tr, lang, setLang } = useI18n();
  const { user, update, setUser, signOut } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const [name, setName] = useState(user.name);
  const [code, setCode] = useState('');
  const [codeErr, setCodeErr] = useState('');
  const [confirm, setConfirm] = useState(null); // {org}
  const [del, setDel] = useState(false);

  const checkCode = async () => {
    setCodeErr('');
    const r = await api.validateReferral(code);
    if (!r.valid) { setCodeErr(t(`ref.${r.reason}`)); return; }
    setConfirm(r);
  };
  const join = async () => {
    setUser(await api.joinOrganization(user.id, code));
    setConfirm(null); setCode(''); toast(t('prof.joined'));
  };
  const download = async () => {
    const data = await api.exportUserData(user.id);
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: 'prepnest-my-data.json' });
    a.click(); URL.revokeObjectURL(url);
  };

  return (
    <div className="page narrow stack">
      <h1 style={{ fontSize: 'var(--step-3)' }}>{t('nav.profile')}</h1>

      <div className="panel">
        <h3>{t('prof.account')}</h3>
        <Field label={t('auth.name')} value={name} onChange={(e) => setName(e.target.value)} />
        <Field label={t('auth.contact')} value={user.contact} readOnly />
        <Field label={t('prof.lang')} as="select" value={lang} onChange={(e) => { setLang(e.target.value); update({ lang: e.target.value }); }}>
          <option value="en">English</option><option value="bn">বাংলা</option>
        </Field>
        <Button onClick={async () => { await update({ name }); toast(t('prof.saved')); }} disabled={name.trim().length < 2 || name === user.name}>{t('prof.save')}</Button>
      </div>

      <div className="panel">
        <h3>{t('p11.prof.h')}</h3>
        {isStudent(user) && user.prep ? (
          <>
            <div className="row">
              <strong>{t('p22.prof.summary')}</strong>
              {user.prep.education?.[0]?.degree && <Badge>{t(`p11.deg.${user.prep.education[0].degree}`)}</Badge>}
            </div>
            <p className="muted" style={{ marginBottom: 0 }}>
              {t('p11.prof.edu')}: {[tr(findMajor(user.prep.major)), user.prep.education?.[0]?.institution].filter(Boolean).join(' · ') || '-'}
            </p>
            {user.prep.courses?.length > 0 && <p className="muted" style={{ marginBottom: 0 }}>{t('p22.prof.courses')}: {user.prep.courses.length}</p>}
          </>
        ) : user.prep?.targetRole ? (
          <>
            <div className="row">
              <strong>{tr(findRole(user.prep.targetRole))}</strong>
              <Badge>{t(`p11.lv.${user.prep.level}`)}</Badge>
              <Badge tone={{ strong: '', partial: 'amber', gap: 'red' }[user.prep.fit]}>{t(`p11.fit.${user.prep.fit}`)}</Badge>
            </div>
            {user.prep.skills?.length > 0 && <p className="muted" style={{ marginBottom: 0 }}>{t('p11.prof.skills')}: {user.prep.skills.map((id) => tr(findSkill(id))).join(', ')}</p>}
          </>
        ) : <p className="muted">{t('p11.prof.none')}</p>}
        <Button variant="secondary" onClick={() => nav('/onboarding')}>{t('p11.prof.edit')}</Button>
      </div>

      <div className="panel">
        <h3>{t('prof.org')}</h3>
        {user.org ? (
          <>
            <p>{t('prof.org.in', { org: user.org.name })}</p>
            <p className="muted">{t('ref.visible')}</p>
            <label className="row" style={{ alignItems: 'flex-start' }}>
              <input type="checkbox" checked={!!user.shareProfile} onChange={async (e) => { await update({ shareProfile: e.target.checked }); toast(t(e.target.checked ? 'p17.share.on' : 'p17.share.off')); }} />
              <span><b>{t('p17.share')}</b><br /><span className="muted">{t('p17.share.p')}</span></span>
            </label>
            <Button variant="secondary" onClick={async () => { setUser(await api.leaveOrganization(user.id)); toast(t('prof.left')); }}>{t('prof.leave')}</Button>
          </>
        ) : (
          <>
            <p className="muted">{t('prof.org.none')}</p>
            <Field label={t('auth.referral')} value={code} onChange={(e) => setCode(e.target.value)} error={codeErr} />
            <Button variant="secondary" disabled={!code.trim()} onClick={checkCode}>{t('prof.join')}</Button>
          </>
        )}
      </div>

      <div className="panel">
        <h3>{t('prof.data')}</h3>
        <p className="muted">{t('prof.data.p')}</p>
        <div className="row">
          <Button variant="secondary" onClick={download}>{t('prof.download')}</Button>
          <Button variant="danger" onClick={() => setDel(true)}>{t('prof.delete')}</Button>
        </div>
      </div>

      {confirm && (
        <Modal title={t('ref.ok', { org: confirm.org })} onClose={() => setConfirm(null)}
          actions={<><Button variant="secondary" onClick={() => setConfirm(null)}>{t('common.cancel')}</Button><Button onClick={join}>{t('ref.agree.btn')}</Button></>}>
          <p>{t('ref.visible')}</p>
        </Modal>
      )}
      {del && (
        <Modal title={t('prof.delete.h')} onClose={() => setDel(false)}
          actions={<><Button variant="secondary" onClick={() => setDel(false)}>{t('common.cancel')}</Button>
            <Button variant="danger" onClick={async () => { await api.deleteAccount(user.id); signOut(); nav('/'); }}>{t('prof.delete')}</Button></>}>
          <p>{t('prof.delete.p')}</p>
        </Modal>
      )}
    </div>
  );
}
