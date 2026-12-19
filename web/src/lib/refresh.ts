// One list of everything that can change when anything changes. The server ties the sections
// together (a file ticks a checklist item, a paid fee ticks a task), so after any write every
// view that reads shared data is marked stale, and only the ones on screen are fetched again.
import { useQueryClient, type QueryClient } from '@tanstack/react-query'

export const SHARED_KEYS = [
  ['me'],
  ['profile'],
  ['syllabus'],
  ['credits'],
  ['credit-match'],
  ['programmes'],
  ['programme'],
  ['compare'],
  ['tasks'],
  ['summary'],
  ['calendar'],
  ['reminders'],
  ['finance'],
  ['visa'],
  ['search'],
  ['activity'],
  ['referees'],
  ['accept-plan'],
  ['copilot'],
] as const

export function refreshAll(queries: QueryClient, except: readonly string[] = []) {
  for (const key of SHARED_KEYS) {
    if (!except.includes(key[0])) void queries.invalidateQueries({ queryKey: key })
  }
}

export function useRefreshAll() {
  const queries = useQueryClient()
  return () => refreshAll(queries)
}
