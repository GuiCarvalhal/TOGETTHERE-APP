import { Toaster } from "@/components/ui/toaster"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { BrowserRouter as Router, Route, Routes, Navigate } from 'react-router-dom';
import PageNotFound from './lib/PageNotFound';
import { AuthProvider } from '@/lib/AuthContext';
import ScrollToTop from './components/ScrollToTop';
import UsageTracker from '@/components/admin/UsageTracker';
import SystemAdminRoute from '@/components/admin/SystemAdminRoute';
import SystemAdmin from '@/pages/SystemAdmin';
import ProtectedRoute from '@/components/ProtectedRoute';
import UnauthenticatedRedirect from '@/components/UnauthenticatedRedirect';
import Login from '@/pages/Login';
import Register from '@/pages/Register';
import ForgotPassword from '@/pages/ForgotPassword';
import ResetPassword from '@/pages/ResetPassword';
import Mfa from '@/pages/Mfa';
import OAuthConsent from '@/pages/OAuthConsent';
import PrivacyPolicy from '@/pages/PrivacyPolicy';
import TripMemories from '@/pages/TripMemories';
import Home from '@/pages/Home';
import HowItWorks from '@/pages/HowItWorks';
import NewGathering from '@/pages/NewGathering';
import GatheringShell from '@/components/GatheringShell';
import GatheringAgent from '@/pages/GatheringAgent';
import AgentPlaceDetail from '@/pages/AgentPlaceDetail';
import GatheringJourney from '@/pages/GatheringJourney';
import GatheringAgenda from '@/pages/GatheringAgenda';
import GatheringInspiration from '@/pages/GatheringInspiration';
import AddSegmentPage from '@/pages/AddSegmentPage';
import ImportEmail from '@/pages/ImportEmail';
import FlightPage from '@/pages/FlightPage';
import JourneyDetail from '@/pages/JourneyDetail';
import GatheringExpenses from '@/pages/GatheringExpenses';
import AddExpensePage from '@/pages/AddExpensePage';
import ExpenseRunningBalance from '@/pages/ExpenseRunningBalance';
import ExpenseStatement from '@/pages/ExpenseStatement';
import ExpenseDetail from '@/pages/ExpenseDetail';
import GatheringMembers from '@/pages/GatheringMembers';
import GatheringSettings from '@/pages/GatheringSettings';
import Profile from '@/pages/Profile';
import ProfileRedirect from '@/components/ProfileRedirect';
import Account from '@/pages/Account';
import AccountSection from '@/pages/AccountSection';
import Inbox from '@/pages/Inbox';
import AddToHomeScreen from '@/pages/AddToHomeScreen';
import JoinGathering from '@/pages/JoinGathering';
import { useOfflinePruneOnMount } from '@/lib/useOfflineSync';
import { LocaleProvider } from '@/lib/i18n';
import { registerOfflineSW } from '@/lib/registerSW';
import { useAuth } from '@/lib/AuthContext';
import { useEffect } from 'react';

function SWRegistrar() {
  const { user } = useAuth();
  useEffect(() => { if (user) registerOfflineSW(); }, [user]);
  return null;
}

function App() {
  useOfflinePruneOnMount();
  return (
    <AuthProvider>
      <LocaleProvider>
      <SWRegistrar />
      <QueryClientProvider client={queryClientInstance}>
        <Router>
          <ScrollToTop />
          {/* Usage journal: one row per screen opened, written silently for every
              signed-in person so the owner's admin area has real numbers. */}
          <UsageTracker />
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            {/* Two-factor: finishes a Google/Microsoft/SSO sign-in that needs a
                second step, and doubles as the manage-2FA settings page. Stays
                outside ProtectedRoute like the other auth surfaces. */}
            <Route path="/mfa" element={<Mfa />} />
            {/* MCP OAuth consent — must stay OUTSIDE ProtectedRoute: the page
                handles the signed-out case itself and preserves the ctx handle. */}
            <Route path="/oauth/consent" element={<OAuthConsent />} />
            {/* Public legal page — must stay OUTSIDE ProtectedRoute so it is
                readable signed-out (Google OAuth verification, app stores). */}
            <Route path="/privacy-policy" element={<PrivacyPolicy />} />
            {/* Public trip album: the closing e-mail and the group chat link
                straight here, so it must open signed out. */}
            <Route path="/memories/:gatheringId" element={<TripMemories />} />
            <Route element={<ProtectedRoute unauthenticatedElement={<UnauthenticatedRedirect />} />}>
              <Route path="/" element={<Home />} />
              <Route path="/account" element={<Account />} />
              {/* Owner-only control room. The gate hides it from everyone else
                  and the backend re-checks the same account before serving data. */}
              <Route path="/system-admin" element={<SystemAdminRoute><SystemAdmin /></SystemAdminRoute>} />
              <Route path="/account/:section" element={<AccountSection />} />
              <Route path="/inbox" element={<Inbox />} />
              <Route path="/add-to-home-screen" element={<AddToHomeScreen />} />
              <Route path="/how-it-works" element={<HowItWorks />} />
              <Route path="/gathering/new" element={<NewGathering />} />
              <Route path="/join/:gatheringId" element={<JoinGathering />} />
              <Route path="/profile/:userId" element={<Profile />} />
              <Route path="/gathering/:id" element={<GatheringShell />}>
                <Route index element={<Navigate to="journey" replace />} />
                <Route path="agent" element={<GatheringAgent />} />
                <Route path="agent/place" element={<AgentPlaceDetail />} />
                <Route path="journey" element={<GatheringJourney />} />
                <Route path="agenda" element={<GatheringAgenda />} />
                <Route path="inspiration" element={<GatheringInspiration />} />
                <Route path="journey/new" element={<AddSegmentPage />} />
                <Route path="journey/import-email" element={<ImportEmail />} />
                <Route path="journey/new/flight" element={<FlightPage />} />
                <Route path="journey/:itemId/edit" element={<FlightPage />} />
                <Route path="journey/:itemId" element={<JourneyDetail />} />
                <Route path="expenses" element={<GatheringExpenses />} />
                {/* The one expense form, as a page: adding (from inside the trip
                    or Home's quick link) and editing an existing expense. */}
                <Route path="expenses/new" element={<AddExpensePage />} />
                <Route path="expenses/:expenseId/edit" element={<AddExpensePage />} />
                <Route path="expenses/balance" element={<ExpenseRunningBalance />} />
                <Route path="expenses/statement/:memberId" element={<ExpenseStatement />} />
                <Route path="expenses/:expenseId" element={<ExpenseDetail />} />
                <Route path="members" element={<GatheringMembers />} />
                <Route path="settings" element={<GatheringSettings />} />
                <Route path="profile/:userId" element={<ProfileRedirect />} />
              </Route>
            </Route>
            <Route path="*" element={<PageNotFound />} />
          </Routes>
          <Toaster />
        </Router>
      </QueryClientProvider>
      </LocaleProvider>
    </AuthProvider>
  )
}

export default App