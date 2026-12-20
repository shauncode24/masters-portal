import { Navigate, Outlet } from 'react-router'
import { useMe } from '../lib/me'
import { useSession } from '../lib/session'
import { Consent } from '../pages/auth/Consent'
import { ErrorState, Loading } from './ui'

/**
 * Everything behind this needs a session and consent.
 * It only decides what to show: the API enforces all of it.
 */
export function Gate() {
  const { session } = useSession()
  const me = useMe(Boolean(session))
  if (session === undefined) return <Loading />
  if (!session) return <Navigate to="/login" replace />

  if (me.data?.consent_required) return <Consent email={me.data.email} />
  if (me.data) return <Outlet />
  if (me.error) return <ErrorState error={me.error} onRetry={() => void me.refetch()} />
  return <Loading />
}
