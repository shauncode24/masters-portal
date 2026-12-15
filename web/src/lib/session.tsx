import { useQueryClient } from '@tanstack/react-query'
import type { Session } from '@supabase/supabase-js'
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { supabase } from './supabase'

interface SessionState {
  /** Undefined until the stored session has been read. */
  session: Session | null | undefined
}

const SessionContext = createContext<SessionState>({ session: undefined })

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const queries = useQueryClient()
  const userId = useRef<string | null>(null)

  useEffect(() => {
    // Fires once with the stored session, then on every change. Calling other auth
    // methods inside this callback would deadlock the client, so it only sets state.
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      const nextUser = next?.user.id ?? null
      // Nothing cached for one account may be shown to another.
      if (userId.current && userId.current !== nextUser) queries.clear()
      userId.current = nextUser
      setSession(next)
    })
    return () => data.subscription.unsubscribe()
  }, [queries])

  return <SessionContext value={{ session }}>{children}</SessionContext>
}

export function useSession() {
  return useContext(SessionContext)
}
