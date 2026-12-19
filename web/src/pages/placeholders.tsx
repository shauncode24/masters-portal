// The page for an address that matches nothing.
import { Compass } from 'lucide-react'
import { Link } from 'react-router'
import { PageHeader } from '../components/layout'
import { buttonClass, EmptyState } from '../components/ui'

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
