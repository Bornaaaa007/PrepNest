import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Loading } from './components/ui';
import { AppLayout, AuthLayout, FocusLayout } from './components/Layouts';
import { GuestOnly, RequireAuth, RequirePrep, RequireStaff } from './components/Guards';
import Landing from './pages/Landing';
import { ChooseAccount, Login, SignupPersonal, SignupOrg, Forgot } from './pages/Auth';
import Onboarding from './pages/Onboarding';
import OnboardingStudent from './pages/OnboardingStudent';
import { isStudent } from './api/viva';
import { useAuth } from './context/AuthContext';
import Dashboard from './pages/Dashboard';
import Profile from './pages/Profile';
import McqSetup from './pages/McqSetup';
import McqSession from './pages/McqSession';
import McqResult from './pages/McqResult';
import MistakeNotebook from './pages/MistakeNotebook';
import { Samples, Legal, NotFound } from './pages/Public';
import Pricing from './pages/Pricing';

// Loaded on demand so the first visit stays small on slow connections (NFR 6.1).
const PrepQuest = lazy(() => import('./pages/PrepQuest'));
const AdminLayout = lazy(() => import('./components/AdminLayout'));
const AdminOverview = lazy(() => import('./pages/admin/AdminOverview'));
const AdminUsers = lazy(() => import('./pages/admin/AdminUsers'));
const AdminOrgs = lazy(() => import('./pages/admin/AdminOrgs'));
const AdminQuestions = lazy(() => import('./pages/admin/AdminQuestions'));
const AdminFlags = lazy(() => import('./pages/admin/AdminFlags'));
const AdminCatalog = lazy(() => import('./pages/admin/AdminCatalog'));
const AdminInterviewBank = lazy(() => import('./pages/admin/AdminInterviewBank'));
const AdminPricing = lazy(() => import('./pages/admin/AdminPricing'));
const AdminPayments = lazy(() => import('./pages/admin/AdminPayments'));
const AdminInterviews = lazy(() => import('./pages/admin/AdminInterviews'));
const AdminStaff = lazy(() => import('./pages/admin/AdminStaff'));
const AdminExperts = lazy(() => import('./pages/admin/AdminExperts'));
const AdminRoles = lazy(() => import('./pages/admin/AdminRoles'));
const AdminAudit = lazy(() => import('./pages/admin/AdminAudit'));
const AdminCodes = lazy(() => import('./pages/admin/AdminCodes'));
const AdminSessions = lazy(() => import('./pages/admin/AdminSessions'));
const AdminMetrics = lazy(() => import('./pages/admin/AdminMetrics'));
const Certificates = lazy(() => import('./pages/Certificates'));
const Verify = lazy(() => import('./pages/Certificates').then((m) => ({ default: m.Verify })));
const OrgPortal = lazy(() => import('./pages/OrgPortal'));
const InterviewSetup = lazy(() => import('./pages/InterviewSetup'));
const InterviewRoom = lazy(() => import('./pages/InterviewRoom'));
const InterviewReport = lazy(() => import('./pages/InterviewReport'));
const Analytics = lazy(() => import('./pages/Analytics'));
const Notifications = lazy(() => import('./pages/Notifications'));
const Readiness = lazy(() => import('./pages/Readiness'));
const Rewards = lazy(() => import('./pages/Rewards'));
const Checkout = lazy(() => import('./pages/Checkout'));
const Invoice = lazy(() => import('./pages/Billing').then((m) => ({ default: m.Invoice })));
const Billing = lazy(() => import('./pages/Billing'));
const ResetPassword = lazy(() => import('./pages/ResetPassword'));

// PrepQuest (LeetCode / Codeforces practice) is for job candidates only; students go back to the dashboard.
function CandidateOnly({ children }) {
  const { user } = useAuth();
  return isStudent(user) ? <Navigate to="/dashboard" replace /> : children;
}

// Students get their own short onboarding; job candidates keep the full job-profile one.
function OnboardingRoute() {
  const { user } = useAuth();
  return isStudent(user) ? <OnboardingStudent /> : <Onboarding />;
}

export default function App() {
  return (
    <Suspense fallback={<Loading />}>
    <Routes>
      <Route element={<AppLayout />}>
        <Route path="/" element={<Landing />} />
        <Route path="/pricing" element={<Pricing />} />
        <Route path="/samples" element={<Samples />} />
        <Route path="/verify/:id" element={<Verify />} />
        <Route path="/privacy" element={<Legal kind="privacy" />} />
        <Route path="/terms" element={<Legal kind="terms" />} />
        {/* Public on purpose: the Supabase recovery link signs the user in, so GuestOnly would redirect them away */}
        <Route path="/reset-password" element={<ResetPassword />} />

        <Route element={<RequireAuth role="personal" />}>
          <Route path="/onboarding" element={<OnboardingRoute />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/readiness" element={<Readiness />} />
          <Route element={<RequirePrep />}>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/practice/setup" element={<McqSetup />} />
            <Route path="/practice/result/:id" element={<McqResult />} />
            <Route path="/practice/mistakes" element={<MistakeNotebook />} />
            <Route path="/prepquest" element={<CandidateOnly><PrepQuest /></CandidateOnly>} />
            <Route path="/code" element={<Navigate to="/prepquest" replace />} />
            <Route path="/interview/setup" element={<InterviewSetup />} />
            <Route path="/interview/report/:id" element={<InterviewReport />} />
            <Route path="/rewards" element={<Rewards />} />
            <Route path="/certificates" element={<Certificates />} />
            <Route path="/checkout/:planId" element={<Checkout />} />
            <Route path="/analytics" element={<Analytics />} />
            <Route path="/billing" element={<Billing />} />
          </Route>
        </Route>
        <Route element={<RequireAuth role="org" />}>
          <Route path="/org" element={<OrgPortal />} />
        </Route>
        <Route element={<RequireAuth />}>
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/billing/invoice/:id" element={<Invoice />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Route>

      <Route element={<GuestOnly />}>
        <Route element={<AuthLayout />}>
          <Route path="/join" element={<ChooseAccount />} />
          <Route path="/login" element={<Login />} />
          <Route path="/signup/personal" element={<SignupPersonal />} />
          <Route path="/signup/organization" element={<SignupOrg />} />
          <Route path="/forgot" element={<Forgot />} />
        </Route>
      </Route>

      <Route element={<RequireAuth role="personal" />}>
        <Route element={<FocusLayout />}>
          <Route path="/practice/session/:id" element={<McqSession />} />
          <Route path="/interview/room/:id" element={<InterviewRoom />} />
        </Route>
      </Route>
      <Route element={<RequireAuth role="admin" />}>
        <Route path="/admin" element={<AdminLayout />}>
          <Route element={<RequireStaff roles={['admin']} />}>
            <Route index element={<AdminOverview />} />
            <Route path="users" element={<AdminUsers />} />
            <Route path="orgs" element={<AdminOrgs />} />
            <Route path="interviews" element={<AdminInterviews />} />
            <Route path="payments" element={<AdminPayments />} />
            <Route path="pricing" element={<AdminPricing />} />
            <Route path="staff" element={<AdminStaff />} />
            <Route path="experts" element={<AdminExperts />} />
            <Route path="metrics" element={<AdminMetrics />} />
            <Route path="codes" element={<AdminCodes />} />
            <Route path="sessions" element={<AdminSessions />} />
            <Route path="audit" element={<AdminAudit />} />
          </Route>
          <Route path="questions" element={<AdminQuestions />} />
          <Route path="flags" element={<AdminFlags />} />
          <Route path="catalog" element={<AdminCatalog />} />
          <Route path="roles" element={<AdminRoles />} />
          <Route path="interview-bank" element={<AdminInterviewBank />} />
        </Route>
      </Route>
      <Route path="/signup" element={<Navigate to="/join" replace />} />
    </Routes>
    </Suspense>
  );
}
