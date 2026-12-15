import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Navigate, Outlet } from 'react-router'
import { ApiError } from '../lib/api'
import { meKey, useMe } from '../lib/me'
import { useSession } from '../lib/session'
import { supabase } from '../lib/supabase'
import { Consent } from '../pages/auth/Consent'
import { MfaChallenge } from '../pages/auth/MfaChallenge'
import { ErrorState, Loading } from './ui'

/**
 * Everything behind this needs a session, a second factor if one is set up, and consent.
 * It only decides what to show: the API enforces all of it.
 */
export function Gate() {
  const { session } = useSession()
  const me = useMe(Boolean(session))
  const queries = useQueryClient()
  const [needsCode, setNeedsCode] = useState(false)
  const token = session?.access_token

  // Asked on every new token, so a reset link or restored session cannot skip the code.
  useEffect(() => {
    if (!token) return setNeedsCode(false)
    let current = true
    void supabase.auth.mfa.getAuthenticatorAssuranceLevel().then(({ data }) => {
      if (current) setNeedsCode(data?.nextLevel === 'aal2' && data.currentLevel !== 'aal2')
    })
    return () => {
      current = false
    }
  }, [token])

  if (session === undefined) return <Loading />
  if (!session) return <Navigate to="/login" replace />

  // The API says so too, for a factor added on another device since this sign-in.
  const refused = me.error instanceof ApiError && me.error.code === 'mfa_required'
  if (needsCode || refused) {
    return (
      <MfaChallenge
        onVerified={() => {
          setNeedsCode(false)
          void queries.resetQueries({ queryKey: meKey })
        }}
      />
    )
  }

  if (me.data?.consent_required) return <Consent email={me.data.email} />
  if (me.data) return <Outlet />
  if (me.error) return <ErrorState error={me.error} onRetry={() => void me.refetch()} />
  return <Loading />
}
