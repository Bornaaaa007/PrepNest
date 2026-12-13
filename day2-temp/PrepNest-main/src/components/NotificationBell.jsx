import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { syncNotifications, unreadCount } from '../api/part4';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';
import NavIcon from './NavIcon';

/** Notifications link with unread count. Re-checks for due notifications on every page change. */
export default function NotificationBell({ withLabel }) {
  const { user } = useAuth();
  const { t } = useI18n();
  const loc = useLocation();
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!user) return;
    syncNotifications(user).then(() => unreadCount(user.id)).then(setN);
  }, [user, loc.pathname]);
  if (!user) return null;
  return (
    <NavLink to="/notifications" className={withLabel ? 'side-link' : 'top-bell'} aria-label={t('p4.nt.h') + (n ? ` (${n})` : '')}>
      <NavIcon name="bell" />
      {withLabel && <span>{t('p4.nt.h')}</span>}
      {n > 0 && <span className="badge red">{n > 9 ? '9+' : n}</span>}
    </NavLink>
  );
}
