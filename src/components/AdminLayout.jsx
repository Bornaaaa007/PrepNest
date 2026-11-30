import PageOutlet from './PageOutlet';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';
import { Badge, Button, LangToggle, Logo } from './ui';

// Admin sees everything; editors only see content pages (Question bank, Flagged questions).
export const ADMIN_NAV = [
  { to: '/admin', key: 'overview', end: true, roles: ['admin'] },
  { to: '/admin/metrics', key: 'metrics', roles: ['admin'] },
  { to: '/admin/users', key: 'users', roles: ['admin'] },
  { to: '/admin/orgs', key: 'orgs', roles: ['admin'] },
  { to: '/admin/codes', key: 'codes', roles: ['admin'] },
  { to: '/admin/sessions', key: 'sessions', roles: ['admin'] },
  { to: '/admin/questions', key: 'questions', roles: ['admin', 'editor'] },
  { to: '/admin/flags', key: 'flags', roles: ['admin', 'editor'] },
  { to: '/admin/catalog', key: 'catalog', roles: ['admin', 'editor'] },
  { to: '/admin/interviews', key: 'interviews', roles: ['admin'] },
  { to: '/admin/payments', key: 'payments', roles: ['admin'] },
  { to: '/admin/pricing', key: 'pricing', roles: ['admin'] },
  { to: '/admin/staff', key: 'staff', roles: ['admin'] },
  { to: '/admin/audit', key: 'audit', roles: ['admin'] },
];

export default function AdminLayout() {
  const { t } = useI18n();
  const { user, signOut } = useAuth();
  const nav = useNavigate();
  const role = user.staffRole || 'admin';
  return (
    <>
      <header className="nav">
        <div className="container">
          <Logo to="/admin" />
          <div className="row">
            <Badge tone={role === 'admin' ? 'red' : 'amber'}>{t(`p5.role.${role}`)}</Badge>
            <span className="muted">{user.name}</span>
            <LangToggle />
            <Button variant="secondary" size="small" onClick={() => { signOut(); nav('/'); }}>{t('nav.logout')}</Button>
          </div>
        </div>
      </header>
      <div className="adm">
        <nav className="adm-side" aria-label={t('p5.nav.label')}>
          {ADMIN_NAV.filter((n) => n.roles.includes(role)).map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end}>{t(`p5.nav.${n.key}`)}</NavLink>
          ))}
        </nav>
        <main className="adm-main"><PageOutlet /></main>
      </div>
    </>
  );
}
