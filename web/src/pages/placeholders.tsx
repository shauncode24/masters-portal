// Screens whose contents arrive in later phases.
import { CalendarDays, FileQuestion, GraduationCap, Sparkles, User, Wallet } from 'lucide-react'
import { Link } from 'react-router'
import { buttonClass, EmptyState } from '../components/ui'
import { countryName } from '../lib/countries'
import { useAccount } from '../lib/me'

const useCountry = () => countryName(useAccount().preferences.country)

export function Profile() {
  return (
    <EmptyState icon={User} title="Your profile is not built yet">
      Marks, tests, experience and documents will live here. They are shared between both countries.
    </EmptyState>
  )
}

export function Universities() {
  return (
    <EmptyState icon={GraduationCap} title={`No universities for ${useCountry()} yet`}>
      Programmes, comparison and your application tracker will appear here.
    </EmptyState>
  )
}

export function Calendar() {
  return (
    <EmptyState icon={CalendarDays} title={`Nothing scheduled for ${useCountry()}`}>
      Deadlines, tasks and reminders will appear here.
    </EmptyState>
  )
}

export function Finance() {
  return (
    <EmptyState icon={Wallet} title={`No costs recorded for ${useCountry()}`}>
      Expenses, budgets and totals in INR, USD and EUR will appear here.
    </EmptyState>
  )
}

export function Copilot() {
  return (
    <EmptyState icon={Sparkles} title="Copilot comes later">
      The assistant is added once the trackers it reads from are working.
    </EmptyState>
  )
}

export function NotFound() {
  return (
    <EmptyState
      icon={FileQuestion}
      title="Page not found"
      action={
        <Link to="/" className={buttonClass()}>
          Go to dashboard
        </Link>
      }
    >
      There is nothing at this address.
    </EmptyState>
  )
}
