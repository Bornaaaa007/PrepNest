import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import * as p4 from '../api/part4';
import { Badge, Button, EmptyState, Loading } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';

const ago = (ts, t) => {
  const m = Math.floor((Date.now() - ts) / 60000);
  if (m < 1) return t('p4.nt.now'); if (m < 60) return t('p4.nt.min', { n: m });
  const h = Math.floor(m / 60); if (h < 24) return t('p4.nt.hr', { n: h });
  return t('p4.nt.day', { n: Math.floor(h / 24) });
};

export default function Notifications() {
  const { t, tr } = useI18n();
  const { user } = useAuth();
  const [list, setList] = useState(null);
  const [prefs, setPrefs] = useState(() => p4.getPrefs(user.id));
  const load = useCallback(async () => { await p4.syncNotifications(user); setList(await p4.listNotifications(user.id)); }, [user]);
  useEffect(() => { load(); }, [load]);
  const savePrefs = async (next) => { setPrefs(next); await p4.setPrefs(user.id, next); setList(await p4.listNotifications(user.id)); };
  if (!list) return <Loading />;
  const types = user.role === 'org' ? ['student', 'plan', 'payment', 'system'] : p4.NOTIF_TYPES.filter((k) => k !== 'student');

  return (
    <div className="page container stack">
      <div className="row between">
        <h1 style={{ fontSize: 'var(--step-3)', margin: 0 }}>{t('p4.nt.h')}</h1>
        <div className="row"><Button size="small" variant="secondary" onClick={async () => { await p4.markAllRead(user.id); load(); }}>{t('p4.nt.readall')}</Button><Button size="small" variant="ghost" onClick={async () => { await p4.clearNotifications(user.id); load(); }}>{t('p4.nt.clear')}</Button></div>
      </div>

      {list.length === 0 ? <EmptyState title={t('p4.nt.empty')} text={t('p4.nt.empty.p')} /> : (
        <div className="stack" style={{ gap: '.6rem' }}>
          {list.map((n) => (
            <div key={n.id} className="panel rule row between" style={{ opacity: n.read ? 0.7 : 1, borderLeftColor: n.read ? 'var(--line)' : undefined }}>
              <div>
                <div className="row"><strong>{tr(n.title)}</strong>{!n.read && <Badge tone="red">{t('p4.nt.new')}</Badge>}<span className="muted" style={{ fontSize: '.8rem' }}>{ago(n.at, t)}</span></div>
                <div className="muted">{tr(n.body)}</div>
              </div>
              <div className="row">
                {n.link && <Link to={n.link} onClick={() => p4.markRead(user.id, n.id)}>{t('p4.nt.open')}</Link>}
                {!n.read && <Button size="small" variant="ghost" onClick={async () => { await p4.markRead(user.id, n.id); load(); }}>{t('p4.nt.mark')}</Button>}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="panel">
        <h3>{t('p4.nt.prefs')}</h3>
        <p className="muted">{t('p4.nt.prefs.p')}</p>
        <div className="grid two">
          <div className="stack" style={{ gap: '.5rem' }}>
            <b>{t('p4.nt.types')}</b>
            {types.map((k) => <label key={k} className="row"><input type="checkbox" checked={prefs.types[k] !== false} onChange={(e) => savePrefs({ ...prefs, types: { ...prefs.types, [k]: e.target.checked } })} />{t(`p4.nt.t.${k}`)}</label>)}
          </div>
          <div className="stack" style={{ gap: '.5rem' }}>
            <b>{t('p4.nt.channels')}</b>
            <label className="row"><input type="checkbox" checked disabled />{t('p4.nt.ch.app')}</label>
            <label className="row"><input type="checkbox" checked={prefs.email} onChange={(e) => savePrefs({ ...prefs, email: e.target.checked })} />{t('p4.nt.ch.email')}</label>
            <label className="row"><input type="checkbox" checked={prefs.sms} onChange={(e) => savePrefs({ ...prefs, sms: e.target.checked })} />{t('p4.nt.ch.sms')}</label>
            <span className="muted" style={{ fontSize: '.8rem' }}>{t('p4.nt.ch.demo')}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
