import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { syncNotifications, unreadCount } from '../api/part4';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';

/** Navbar bell. Re-checks for due notifications on every page change. */
export default function NotificationBell() {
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
    <NavLink to="/notifications" aria-label={t('p4.nt.h') + (n ? ` (${n})` : '')} style={{ position: 'relative' }}>
      🔔{n > 0 && <span className="badge red" style={{ marginInlineStart: 4 }}>{n > 9 ? '9+' : n}</span>}
    </NavLink>
  );
}
