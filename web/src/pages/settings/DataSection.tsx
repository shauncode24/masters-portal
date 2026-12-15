import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Download } from 'lucide-react'
import { DeleteAccount } from '../../components/DeleteAccount'
import { Panel, SettingRow } from '../../components/layout'
import { Button, Notice } from '../../components/ui'
import { api, call, type Job } from '../../lib/api'
import { useAccount } from '../../lib/me'

const exportKey = ['export']

const running = (job: Job | null | undefined) =>
  job?.status === 'queued' || job?.status === 'running'

async function save(jobId: string) {
  const blob = await call(
    api.GET('/api/settings/export/{job_id}/download', {
      params: { path: { job_id: jobId } },
      parseAs: 'blob',
    }),
  )
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob as Blob)
  link.download = `masters-portal-export-${new Date().toISOString().slice(0, 10)}.zip`
  link.click()
  URL.revokeObjectURL(link.href)
}

function Export() {
  const queries = useQueryClient()
  const latest = useQuery({
    queryKey: exportKey,
    queryFn: () => call(api.GET('/api/settings/export')),
    // Poll only while the worker has the job.
    refetchInterval: (query) => (running(query.state.data) ? 2000 : false),
  })
  const request = useMutation({
    mutationFn: () => call(api.POST('/api/settings/export')),
    onSuccess: (job) => queries.setQueryData(exportKey, job),
  })
  const download = useMutation({ mutationFn: save })

  const job = latest.data
  const error = request.error ?? download.error ?? latest.error

  return (
    <div className="space-y-2">
      <SettingRow title="Export everything" note="All records and files, as one zip.">
        <Button variant="secondary" className="min-h-9 px-3 text-[13px]" busy={request.isPending || running(job)} onClick={() => request.mutate()}>
          {running(job) ? `Preparing ${job!.progress}%` : 'Export'}
        </Button>
        {job?.status === 'succeeded' && (
          <Button className="min-h-9 px-3 text-[13px]" busy={download.isPending} onClick={() => download.mutate(job.id)}>
            <Download aria-hidden className="size-4" />
            Download
          </Button>
        )}
      </SettingRow>
      {job?.status === 'succeeded' && (
        <p className="text-xs text-text-muted">Ready, made {new Date(job.updated_at).toLocaleString()}.</p>
      )}
      {job?.status === 'failed' && <Notice tone="danger">The export could not be made. Try again.</Notice>}
      {error && <Notice tone="danger">{error.message}</Notice>}
    </div>
  )
}

export function DataSection() {
  const { email } = useAccount()
  return (
    <Panel title="Your data" note="A copy of what the app holds, or removing it.">
      <Export />
      <div className="border-t border-border pt-3">
        <SettingRow title="Delete account" note="Removes your data for good. Export first if you want a copy.">
          <DeleteAccount email={email} />
        </SettingRow>
      </div>
    </Panel>
  )
}
