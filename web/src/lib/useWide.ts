import { useSyncExternalStore } from 'react'

const QUERY = '(min-width: 1024px)'
const query = () => window.matchMedia?.(QUERY)

/** True on a desktop-sized screen (where the sidebar shows). False where it cannot be told. */
export function useWide() {
  return useSyncExternalStore(
    (notify) => {
      const list = query()
      list?.addEventListener('change', notify)
      return () => list?.removeEventListener('change', notify)
    },
    () => query()?.matches ?? false,
    () => false,
  )
}
