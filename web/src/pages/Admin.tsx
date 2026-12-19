// For the administrator: who has an account, how much they store, and which background jobs
// failed. No screen shows what is inside anyone's records.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Panel, PageHeader, SettingRow } from '../components/layout'
import { Button, ErrorState, Loading, Notice } from '../components/ui'
import { api, call } from '../lib/api'
import { useAccount } from '../lib/me'

const day = (value: string | null) => (value ? new Date(value).toLocaleDateString('en-GB') : 'never')
const size = (bytes: number) => `${(bytes / (1024 * 1024)).toFixed(1)} MB`

export function Admin() {
  const me = useAccount()
  const queries = useQueryClient()
  const overview = useQuery({ queryKey: ['admin'], queryFn: () => call(api.GET('/api/admin')) })
  const remove = useMutation({
    mutationFn: (account: { id: string; email: string }) =>
      call(api.DELETE('/api/admin/accounts/{user_id}', { params: { path: { user_id: account.id } }, body: { confirm_email: account.email } })),
    onSuccess: () => queries.invalidateQueries({ queryKey: ['admin'] }),
  })

  const ai = useMutation({
    mutationFn: (account: { id: string; enabled: boolean }) =>
      call(api.PATCH('/api/admin/accounts/{user_id}/ai', { params: { path: { user_id: account.id } }, body: { enabled: account.enabled } })),
    onSuccess: () => queries.invalidateQueries({ queryKey: ['admin'] }),
  })

  if (overview.error) return <ErrorState error={overview.error} onRetry={() => void overview.refetch()} />
  if (!overview.data) return <Loading />
  const { accounts, failures, storage_quota_mb } = overview.data

  function ask(id: string, email: string) {
    const typed = window.prompt(`This removes the account and everything in it. Type ${email} to confirm.`)
    if (typed?.trim().toLowerCase() === email.toLowerCase()) remove.mutate({ id, email })
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Admin" />
      <Panel title="Accounts" note={`Each account may store ${storage_quota_mb} MB.`} aside={String(accounts.length)}>
        <div className="divide-y divide-border">
          {accounts.map((a) => (
            <SettingRow
              key={a.user_id}
              title={a.email}
              note={`${a.role} · joined ${day(a.created_at)} · last sign-in ${day(a.last_sign_in_at)} · ${size(a.storage_bytes)}`}
            >
              {a.role !== 'admin' && (
                <Button
                  variant="secondary"
                  className="min-h-9 px-3 text-[13px]"
                  aria-pressed={a.ai_enabled}
                  onClick={() => ai.mutate({ id: a.user_id, enabled: !a.ai_enabled })}
                >
                  {a.ai_enabled ? 'AI allowed: turn off' : 'Allow AI'}
                </Button>
              )}
              {a.user_id !== me.user_id && (
                <Button variant="secondary" className="min-h-9 px-3 text-[13px]" onClick={() => ask(a.user_id, a.email)}>
                  Delete
                </Button>
              )}
            </SettingRow>
          ))}
        </div>
        {remove.error && <Notice tone="danger">{remove.error.message}</Notice>}
        {ai.error && <Notice tone="danger">{ai.error.message}</Notice>}
      </Panel>
      <Panel title="Failed background jobs" aside={String(failures.length)}>
        {failures.length ? (
          <pre className="overflow-x-auto text-xs">{failures.map((f) => Object.values(f).join(' · ')).join('\n')}</pre>
        ) : (
          <p className="text-[13px] text-text-muted">None.</p>
        )}
      </Panel>
    </div>
  )
}
