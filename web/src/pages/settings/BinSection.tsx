import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Panel, SettingRow } from '../../components/layout'
import { Button, Notice } from '../../components/ui'
import { api, call } from '../../lib/api'
import { formatDay } from '../../lib/planner'

/** Removed programmes, files and expenses, kept for 30 days. */
export function BinSection() {
  const queries = useQueryClient()
  const bin = useQuery({ queryKey: ['bin'], queryFn: () => call(api.GET('/api/bin')) })
  // A restored record can show up almost anywhere, so everything is read again.
  const after = { onSuccess: () => queries.invalidateQueries() }
  const restore = useMutation({
    mutationFn: (id: string) => call(api.POST('/api/bin/{item_id}/restore', { params: { path: { item_id: id } } })),
    ...after,
  })
  const purge = useMutation({
    mutationFn: (id: string) => call(api.DELETE('/api/bin/{item_id}', { params: { path: { item_id: id } } })),
    ...after,
  })
  const error = bin.error ?? restore.error ?? purge.error

  return (
    <Panel title="Bin" note="Removed programmes, files and expenses stay here for 30 days.">
      {bin.data?.length ? (
        <div className="divide-y divide-border">
          {bin.data.map((item) => (
            <SettingRow
              key={item.id}
              title={item.label}
              note={`${item.kind[0].toUpperCase()}${item.kind.slice(1)} · gone for good on ${formatDay(item.expires_at.slice(0, 10))}`}
            >
              <Button variant="secondary" className="min-h-9 px-3 text-[13px]" busy={restore.isPending && restore.variables === item.id} onClick={() => restore.mutate(item.id)}>
                Restore
              </Button>
              <Button
                variant="secondary"
                className="min-h-9 px-3 text-[13px]"
                onClick={() => window.confirm(`Delete “${item.label}” for good?`) && purge.mutate(item.id)}
              >
                Delete
              </Button>
            </SettingRow>
          ))}
        </div>
      ) : (
        <p className="text-[13px] text-text-muted">{bin.isLoading ? 'Loading…' : 'The bin is empty.'}</p>
      )}
      {error && <Notice tone="danger">{error.message}</Notice>}
    </Panel>
  )
}
