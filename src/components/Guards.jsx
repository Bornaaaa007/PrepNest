import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Loading } from './ui';

export const homeFor = (u) => (u.role === 'admin' ? '/admin' : u.role === 'org' ? '/org' : u.prep ? '/dashboard' : '/onboarding');

/** Requires login. role='personal' | 'org' optionally restricts access. */
export function RequireAuth({ role }) {
  const { user, ready } = useAuth();
  const loc = useLocation();
  if (!ready) return <Loading />;
  if (!user) return <Navigate to="/login" state={{ from: loc.pathname }} replace />;
  if (role && user.role !== role) return <Navigate to={user.role === 'admin' ? '/admin' : user.role === 'org' ? '/org' : '/dashboard'} replace />;
  return <Outlet />;
}

/** Same as RequireAuth('personal') but also sends users who skipped onboarding there first. */
export function RequirePrep() {
  const { user } = useAuth();
  if (!user.prep) return <Navigate to="/onboarding" replace />;
  return <Outlet />;
}

/** Login/signup pages: bounce logged-in users to their home. */
export function GuestOnly() {
  const { user, ready } = useAuth();
  if (!ready) return <Loading />;
  if (user) return <Navigate to={homeFor(user)} replace />;
  return <Outlet />;
}

/** Inside the admin panel: only the listed staff roles may open the page (editors see content pages only). */
export function RequireStaff({ roles }) {
  const { user } = useAuth();
  if (!roles.includes(user.staffRole || 'admin')) return <Navigate to="/admin/questions" replace />;
  return <Outlet />;
}
