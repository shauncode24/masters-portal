// Screens built in later phases. Each has an empty state, so navigation works now.
import {
  CalendarDays,
  Compass,
  GraduationCap,
  IdCard,
  MessageSquare,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import { Link } from 'react-router'
import { PageHeader } from '../components/layout'
import { buttonClass, EmptyState } from '../components/ui'
import { countryName } from '../lib/countries'
import { useAccount } from '../lib/me'

function Soon({
  page,
  icon,
  title,
  children,
}: {
  page: string
  icon: LucideIcon
  title: string
  children: string
}) {
  return (
    <>
      <PageHeader title={page} country />
      <EmptyState icon={icon} title={title}>
        {children}
      </EmptyState>
    </>
  )
}

export function Universities() {
  const country = countryName(useAccount().preferences.country)
  return (
    <Soon page="Universities" icon={GraduationCap} title={`No universities for ${country} yet`}>
      Adding programmes and tracking applications comes in the next part of the build.
    </Soon>
  )
}

export function Calendar() {
  return (
    <Soon page="Calendar" icon={CalendarDays} title="Nothing scheduled">
      Deadlines and tasks arrive with the application tracker.
    </Soon>
  )
}

export function Finance() {
  return (
    <Soon page="Finance" icon={Wallet} title="No expenses yet">
      The finance tracker is built after the application tracker.
    </Soon>
  )
}

export function Visa() {
  return (
    <Soon page="Visa and relocation" icon={IdCard} title="No checklist yet">
      Visa and pre-departure steps are built after the finance tracker.
    </Soon>
  )
}

export function Copilot() {
  return (
    <Soon page="AI Copilot" icon={MessageSquare} title="Copilot is not available yet">
      It is built last, once your records are in the app.
    </Soon>
  )
}

export function NotFound() {
  return (
    <EmptyState
      icon={Compass}
      title="Page not found"
      action={
        <Link to="/" className={buttonClass()}>
          Go to dashboard
        </Link>
      }
    >
      The address does not match any screen.
    </EmptyState>
  )
}
