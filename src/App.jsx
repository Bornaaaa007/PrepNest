import { Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout, AuthLayout, FocusLayout } from './components/Layouts';
import { GuestOnly, RequireAuth, RequirePrep, RequireStaff } from './components/Guards';
import AdminLayout from './components/AdminLayout';
import AdminOverview from './pages/admin/AdminOverview';
import AdminUsers from './pages/admin/AdminUsers';
import AdminOrgs from './pages/admin/AdminOrgs';
import AdminQuestions from './pages/admin/AdminQuestions';
import AdminFlags from './pages/admin/AdminFlags';
import AdminCatalog from './pages/admin/AdminCatalog';
import AdminPricing from './pages/admin/AdminPricing';
import AdminPayments from './pages/admin/AdminPayments';
import AdminInterviews from './pages/admin/AdminInterviews';
import AdminStaff from './pages/admin/AdminStaff';
import AdminAudit from './pages/admin/AdminAudit';
import AdminCodes from './pages/admin/AdminCodes';
import AdminSessions from './pages/admin/AdminSessions';
import Landing from './pages/Landing';
import { ChooseAccount, Login, SignupPersonal, SignupOrg, Forgot } from './pages/Auth';
import Onboarding from './pages/Onboarding';
import Dashboard from './pages/Dashboard';
import Profile from './pages/Profile';
import McqSetup from './pages/McqSetup';
import McqSession from './pages/McqSession';
import McqResult from './pages/McqResult';
import MistakeNotebook from './pages/MistakeNotebook';
import { Samples, Legal, NotFound } from './pages/Public';
import Pricing from './pages/Pricing';
import Checkout from './pages/Checkout';
import OrgPortal from './pages/OrgPortal';
import InterviewSetup from './pages/InterviewSetup';
import { IeltsHub, IeltsRunner } from './pages/Ielts';
import Analytics from './pages/Analytics';
import Billing, { Invoice } from './pages/Billing';
import Notifications from './pages/Notifications';
import Readiness from './pages/Readiness';
import InterviewRoom from './pages/InterviewRoom';
import InterviewReport from './pages/InterviewReport';
import Rewards from './pages/Rewards';

export default function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route path="/" element={<Landing />} />
        <Route path="/pricing" element={<Pricing />} />
        <Route path="/samples" element={<Samples />} />
        <Route path="/privacy" element={<Legal kind="privacy" />} />
        <Route path="/terms" element={<Legal kind="terms" />} />

        <Route element={<RequireAuth role="personal" />}>
          <Route path="/onboarding" element={<Onboarding />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/readiness" element={<Readiness />} />
          <Route element={<RequirePrep />}>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/practice/setup" element={<McqSetup />} />
            <Route path="/practice/result/:id" element={<McqResult />} />
            <Route path="/practice/mistakes" element={<MistakeNotebook />} />
            <Route path="/interview/setup" element={<InterviewSetup />} />
            <Route path="/interview/report/:id" element={<InterviewReport />} />
            <Route path="/rewards" element={<Rewards />} />
            <Route path="/checkout/:planId" element={<Checkout />} />
            <Route path="/ielts" element={<IeltsHub />} />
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
          <Route path="/ielts/:section" element={<IeltsRunner />} />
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
            <Route path="codes" element={<AdminCodes />} />
            <Route path="sessions" element={<AdminSessions />} />
            <Route path="audit" element={<AdminAudit />} />
          </Route>
          <Route path="questions" element={<AdminQuestions />} />
          <Route path="flags" element={<AdminFlags />} />
          <Route path="catalog" element={<AdminCatalog />} />
        </Route>
      </Route>
      <Route path="/signup" element={<Navigate to="/join" replace />} />
    </Routes>
  );
}
