// Screens built in later phases. Each has an empty state, so navigation works now.
import {
  Compass,
  MessageSquare,
  type LucideIcon,
} from 'lucide-react'
import { Link } from 'react-router'
import { PageHeader } from '../components/layout'
import { buttonClass, EmptyState } from '../components/ui'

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
      <PageHeader title={page} />
      <EmptyState icon={icon} title={title}>
        {children}
      </EmptyState>
    </>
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
    <>
      <PageHeader title="Not found" />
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
    </>
  )
}
