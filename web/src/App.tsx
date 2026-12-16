import { Route, Routes } from 'react-router'
import { AppShell } from './components/AppShell'
import { Gate } from './components/Gate'
import { OfflineBanner } from './components/OfflineBanner'
import { ForgotPassword } from './pages/auth/ForgotPassword'
import { Login } from './pages/auth/Login'
import { ResetPassword } from './pages/auth/ResetPassword'
import { SignUp } from './pages/auth/SignUp'
import { Dashboard } from './pages/Dashboard'
import { Calendar } from './pages/calendar/Calendar'
import { Copilot, NotFound } from './pages/placeholders'
import { Visa } from './pages/Visa'
import { FinancePage } from './pages/finance/Finance'
import { Compare } from './pages/universities/Compare'
import { ProgrammeDetail } from './pages/universities/ProgrammeDetail'
import { EditProgramme, NewProgramme } from './pages/universities/ProgrammeForm'
import { Universities } from './pages/universities/Universities'
import { Privacy } from './pages/Privacy'
import { Onboarding } from './pages/onboarding/Wizard'
import { CreditsPage } from './pages/profile/Credits'
import { SectionPage, UploadsPage } from './pages/profile/ProfilePages'
import { Profile } from './pages/profile/Profile'
import { SearchPage } from './pages/Search'
import { Settings } from './pages/settings/Settings'

export function App() {
  return (
    <>
      <OfflineBanner />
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
            <Route path="*" element={<NotFound />} />
          </Route>
        </Route>
      </Routes>
    </>
  )
}
