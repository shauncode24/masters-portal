import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, call, type Me, type MeUpdate } from './api'

export const meKey = ['me']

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
  return change.country
    ? { ...me, preferences: { ...me.preferences, country: change.country } }
    : me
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
    onSuccess: (me) => queries.setQueryData(meKey, me),
  })
}
