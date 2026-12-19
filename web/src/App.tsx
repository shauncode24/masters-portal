import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router'
import { AppShell } from './components/AppShell'
import { Gate } from './components/Gate'
import { OfflineBanner } from './components/OfflineBanner'
import { Loading } from './components/ui'
import { UnsavedGuard } from './components/UnsavedGuard'
import { ForgotPassword } from './pages/auth/ForgotPassword'
import { Login } from './pages/auth/Login'
import { ResetPassword } from './pages/auth/ResetPassword'
import { SignUp } from './pages/auth/SignUp'
import { Dashboard } from './pages/Dashboard'

const Admin = lazy(() => import('./pages/Admin').then((m) => ({ default: m.Admin })))
const Calendar = lazy(() => import('./pages/calendar/Calendar').then((m) => ({ default: m.Calendar })))
const Copilot = lazy(() => import('./pages/copilot/Copilot').then((m) => ({ default: m.CopilotPage })))
const NotFound = lazy(() => import('./pages/placeholders').then((m) => ({ default: m.NotFound })))
const Visa = lazy(() => import('./pages/Visa').then((m) => ({ default: m.Visa })))
const FinancePage = lazy(() => import('./pages/finance/Finance').then((m) => ({ default: m.FinancePage })))
const Compare = lazy(() => import('./pages/universities/Compare').then((m) => ({ default: m.Compare })))
const ProgrammeDetail = lazy(() => import('./pages/universities/ProgrammeDetail').then((m) => ({ default: m.ProgrammeDetail })))
const EditProgramme = lazy(() => import('./pages/universities/ProgrammeForm').then((m) => ({ default: m.EditProgramme })))
const NewProgramme = lazy(() => import('./pages/universities/ProgrammeForm').then((m) => ({ default: m.NewProgramme })))
const Universities = lazy(() => import('./pages/universities/Universities').then((m) => ({ default: m.Universities })))
const Privacy = lazy(() => import('./pages/Privacy').then((m) => ({ default: m.Privacy })))
const Onboarding = lazy(() => import('./pages/onboarding/Wizard').then((m) => ({ default: m.Onboarding })))
const CreditsPage = lazy(() => import('./pages/profile/Credits').then((m) => ({ default: m.CreditsPage })))
const SectionPage = lazy(() => import('./pages/profile/ProfilePages').then((m) => ({ default: m.SectionPage })))
const UploadsPage = lazy(() => import('./pages/profile/ProfilePages').then((m) => ({ default: m.UploadsPage })))
const Profile = lazy(() => import('./pages/profile/Profile').then((m) => ({ default: m.Profile })))
const SearchPage = lazy(() => import('./pages/Search').then((m) => ({ default: m.SearchPage })))
const Settings = lazy(() => import('./pages/settings/Settings').then((m) => ({ default: m.Settings })))

export function App() {
  return (
    <>
      <OfflineBanner />
      <UnsavedGuard />
      <Suspense fallback={<Loading />}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<SignUp />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route element={<Gate />}>
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/onboarding/:section" element={<Onboarding />} />
          <Route element={<AppShell />}>
            <Route path="/" element={<Dashboard />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/profile/uploads" element={<UploadsPage />} />
            <Route path="/profile/credits" element={<CreditsPage />} />
            <Route path="/profile/:section" element={<SectionPage />} />
            <Route path="/universities" element={<Universities />} />
            <Route path="/universities/new" element={<NewProgramme />} />
            <Route path="/universities/compare" element={<Compare />} />
            <Route path="/universities/:id" element={<ProgrammeDetail />} />
            <Route path="/universities/:id/edit" element={<EditProgramme />} />
            <Route path="/calendar" element={<Calendar />} />
            <Route path="/finance/*" element={<FinancePage />} />
            <Route path="/visa" element={<Visa />} />
            <Route path="/copilot" element={<Copilot />} />
            <Route path="/search" element={<SearchPage />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/admin" element={<Admin />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Route>
      </Routes>
      </Suspense>
    </>
  )
}
