import PageOutlet from './PageOutlet';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';
import { Badge } from './ui';
import SidebarShell from './Sidebar';
import NavIcon from './NavIcon';

// Admin sees everything; editors only see content pages (Question bank, Flagged questions).
export const ADMIN_NAV = [
  { to: '/admin', key: 'overview', icon: 'home', end: true, roles: ['admin'] },
  { to: '/admin/metrics', key: 'metrics', icon: 'chart', roles: ['admin'] },
  { to: '/admin/users', key: 'users', icon: 'users', roles: ['admin'] },
  { to: '/admin/orgs', key: 'orgs', icon: 'building', roles: ['admin'] },
  { to: '/admin/codes', key: 'codes', icon: 'ticket', roles: ['admin'] },
  { to: '/admin/sessions', key: 'sessions', icon: 'clock', roles: ['admin'] },
  { to: '/admin/questions', key: 'questions', icon: 'question', roles: ['admin', 'editor'] },
  { to: '/admin/flags', key: 'flags', icon: 'flag', roles: ['admin', 'editor'] },
  { to: '/admin/catalog', key: 'catalog', icon: 'grid', roles: ['admin', 'editor'] },
  { to: '/admin/roles', key: 'roles', icon: 'sliders', roles: ['admin', 'editor'] },
  { to: '/admin/interview-bank', key: 'ivbank', icon: 'mic', roles: ['admin', 'editor'] },
  { to: '/admin/interviews', key: 'interviews', icon: 'headphones', roles: ['admin'] },
  { to: '/admin/payments', key: 'payments', icon: 'card', roles: ['admin'] },
  { to: '/admin/pricing', key: 'pricing', icon: 'sliders', roles: ['admin'] },
  { to: '/admin/experts', key: 'experts', icon: 'award', roles: ['admin'] },
  { to: '/admin/staff', key: 'staff', icon: 'shield', roles: ['admin'] },
  { to: '/admin/audit', key: 'audit', icon: 'list', roles: ['admin'] },
];

export default function AdminLayout() {
  const { t } = useI18n();
  const { user, signOut } = useAuth();
  const nav = useNavigate();
  const role = user.staffRole || 'admin';
  const links = ADMIN_NAV.filter((n) => n.roles.includes(role)).map((n) => ({ ...n, label: t(`p5.nav.${n.key}`) }));
  return (
    <SidebarShell
      home="/admin"
      bell={false}
      links={links}
      account={<p className="side-user">{user.name} <Badge tone={role === 'admin' ? 'red' : 'amber'}>{t(`p5.role.${role}`)}</Badge></p>}
      actions={<button className="btn side-btn" onClick={() => { signOut(); nav('/'); }}><NavIcon name="logout" />{t('nav.logout')}</button>}
    >
      <main className="adm-main"><PageOutlet /></main>
    </SidebarShell>
  );
}
