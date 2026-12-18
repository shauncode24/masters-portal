import { useEffect } from 'react'
import { useBlocker } from 'react-router'
import { hasUnsavedChanges } from './form'

/** Asks before typed input is lost: on any page change, the Back button, a reload or closing the tab. */
export function UnsavedGuard() {
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      currentLocation.pathname !== nextLocation.pathname &&
      // The setup wizard saves and moves on in one step, and asks for itself.
      !currentLocation.pathname.startsWith('/onboarding') &&
      hasUnsavedChanges(),
  )

  useEffect(() => {
    if (blocker.state !== 'blocked') return
    if (window.confirm('You have changes that are not saved. Leave anyway?')) blocker.proceed()
    else blocker.reset()
  }, [blocker])

  useEffect(() => {
    const onUnload = (event: BeforeUnloadEvent) => hasUnsavedChanges() && event.preventDefault()
    window.addEventListener('beforeunload', onUnload)
    return () => window.removeEventListener('beforeunload', onUnload)
  }, [])

  return null
}
