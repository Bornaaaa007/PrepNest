import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Loading } from './ui';

/** Requires login. role='personal' | 'org' optionally restricts access. */
export function RequireAuth({ role }) {
  const { user, ready } = useAuth();
  const loc = useLocation();
  if (!ready) return <Loading />;
  if (!user) return <Navigate to="/login" state={{ from: loc.pathname }} replace />;
  if (role && user.role !== role) return <Navigate to={user.role === 'org' ? '/org' : '/dashboard'} replace />;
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
  if (user) return <Navigate to={user.role === 'org' ? '/org' : user.prep ? '/dashboard' : '/onboarding'} replace />;
  return <Outlet />;
}
