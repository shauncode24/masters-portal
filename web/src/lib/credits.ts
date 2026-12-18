// German credit matching: types and queries. Every figure is worked out by the server.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, call } from './api'
import { useRefreshAll } from './refresh'
import type { components } from './api-schema'

type Schemas = components['schemas']
export type Overview = Schemas['CreditOverview']
export type Course = Schemas['CourseCredit']
export type Match = Schemas['CreditMatch']
export type Summary = Schemas['CreditSummary']
export type Rules = Schemas['CreditRules-Output']

export const creditsKey = ['credits']

export function useCredits() {
  return useQuery({ queryKey: creditsKey, queryFn: () => call(api.GET('/api/credits')) })
}

/** A change to the user's own figures; the server returns everything recalculated. */
export function useCreditChange<T>(change: (input: T) => Promise<Overview>) {
  const queries = useQueryClient()
  const refresh = useRefreshAll()
  return useMutation({
    mutationFn: change,
    onSuccess: (overview) => {
      refresh()
      queries.setQueryData(creditsKey, overview)
    },
  })
}

export function useMatch(programmeId: string) {
  return useQuery({
    queryKey: ['credit-match', programmeId],
    queryFn: () => call(api.GET('/api/programmes/{programme_id}/credit-match', { params: { path: { programme_id: programmeId } } })),
  })
}

/** Where each German programme stands, for the list. Refreshed with the matches. */
export function useCreditSummaries(enabled: boolean) {
  return useQuery({ queryKey: ['credit-match', 'summaries'], enabled, queryFn: () => call(api.GET('/api/credit-summaries')) })
}
