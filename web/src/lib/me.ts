import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, call, type Me, type MeUpdate } from './api'
import { refreshAll } from './refresh'

export const meKey = ['me']

/** Stored once the wizard is finished or left, so that it is not opened again by itself. */
export const SETUP_DONE = 'done'

/** The wizard step to resume at, if setup was started and not finished. */
export const resumeStep = (step: string | null | undefined) =>
  step && step !== SETUP_DONE ? step : null

export function useMe(enabled = true) {
  return useQuery({ queryKey: meKey, queryFn: () => call(api.GET('/api/me')), enabled })
}

/** For screens inside the signed-in shell, where the account is already loaded. */
export function useAccount(): Me {
  const { data } = useMe()
  if (!data) throw new Error('useAccount needs a loaded account')
  return data
}

function preview(me: Me, change: MeUpdate): Me {
  const { country, cgpa_method } = change
  if (!country && !cgpa_method) return me
  return {
    ...me,
    preferences: { ...me.preferences, ...(country && { country }), ...(cgpa_method && { cgpa_method }) },
  }
}

export function useUpdateMe() {
  const queries = useQueryClient()
  return useMutation({
    mutationFn: (change: MeUpdate) => call(api.PATCH('/api/me', { body: change })),
    // The country toggle must respond at once, so it is applied before the server answers.
    onMutate: async (change) => {
      await queries.cancelQueries({ queryKey: meKey })
      const previous = queries.getQueryData<Me>(meKey)
      if (previous) queries.setQueryData(meKey, preview(previous, change))
      return { previous }
    },
    onError: (_error, _change, context) => queries.setQueryData(meKey, context?.previous),
    onSuccess: (me) => {
      queries.setQueryData(meKey, me)
      // The server shows one country at a time, so every list is read again.
      refreshAll(queries, ['me'])
    },
  })
}
