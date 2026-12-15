import { CircleAlert, CircleCheck, Clock, FileWarning, Settings2 } from 'lucide-react'
import { Link } from 'react-router'
import { COMPACT, headButton, PageHead, Panel, Pill, Tile } from '../../components/layout'
import { attention, reviewCount, type Attention } from '../../lib/attention'
import type { Profile } from '../../lib/profile'
import { sectionOf } from './slots'

const ICON: Record<Attention['kind'], typeof CircleAlert> = {
  warning: CircleAlert,
  upload: FileWarning,
  clock: Clock,
  setup: Settings2,
}
const ICON_STYLE: Record<Attention['kind'], string> = {
  warning: 'text-warning',
  upload: 'text-danger',
  clock: 'text-warning',
  setup: 'text-text-muted',
}

export function Uploads({ profile }: { profile: Profile }) {
  const rows = profile.uploads.map((upload) => {
    const files = profile.documents.filter((d) => d.slot === upload.slot && !d.superseded)
    const expired = profile.tests.some((t) => upload.slot === `test:${t.id}` && t.expired)
    const state = !upload.uploaded ? 'missing' : expired ? 'expired' : 'uploaded'
    return { upload, files, state } as const
  })
  const count = (s: string) => rows.filter((r) => r.state === s).length
  const items = attention(profile)
  const toConfirm = reviewCount(profile)

  return (
    <div className={`space-y-5 text-[13px] ${COMPACT}`}>
      <PageHead
        eyebrow="Your master record."
        title="Review queue"
        note="What needs your eyes: values to confirm, checks that failed, and documents that are missing or expired."
      >
        <Link to="/profile" className={headButton('outline')}>
          My Profile
        </Link>
      </PageHead>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Records to confirm" value={toConfirm} note="Read from your documents" tone={toConfirm ? undefined : 'success'} />
        <Tile label="Missing documents" value={count('missing')} note={`of ${rows.length} slots`} tone={count('missing') ? 'danger' : 'success'} />
        <Tile label="Expired" value={count('expired')} note="Test results past their date" tone={count('expired') ? 'danger' : 'success'} />
        <Tile label="Uploaded" value={count('uploaded')} note="In and current" />
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <Panel title="Needs your review" aside={items.length ? `${items.length} open` : undefined} note="Work through these first.">
          {items.length ? (
            <ul className="divide-y divide-border">
              {items.map((item) => {
                const Icon = ICON[item.kind]
                return (
                  <li key={item.key} className="flex items-start gap-3 py-2.5">
                    <Icon aria-hidden className={`mt-0.5 size-4 shrink-0 ${ICON_STYLE[item.kind]}`} />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{item.title}</p>
                      <p className="text-xs text-text-muted">{item.detail}</p>
                    </div>
                    <Link to={item.to} className="shrink-0 text-xs font-medium text-accent">
                      {item.action}
                    </Link>
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="flex items-center gap-2 rounded-lg bg-surface-muted p-3 text-xs text-success">
              <CircleCheck aria-hidden className="size-4" /> Nothing needs review.
            </p>
          )}
        </Panel>

        <Panel title="Uploads" note="Every document the profile asks for." aside={`${count('uploaded')} of ${rows.length} uploaded`}>
          {rows.length ? (
            <ul className="divide-y divide-border">
              {rows.map(({ upload, files, state }) => (
                <li key={upload.slot} className="flex items-center gap-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <Link to={`/profile/${sectionOf(upload.slot)}`} className="font-medium text-accent">
                      {upload.label}
                    </Link>
                    <p className="truncate text-xs text-text-muted">
                      {files.length > 1 ? `${files.length} files` : (files[0]?.filename ?? 'No file')}
                    </p>
                  </div>
                  <Pill tone={state === 'uploaded' ? 'success' : 'danger'}>
                    {state === 'missing' ? 'Missing' : state === 'expired' ? 'Expired' : 'Uploaded'}
                  </Pill>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-lg bg-surface-muted p-3 text-xs text-text-muted">Nothing to upload yet.</p>
          )}
          {profile.documents.some((d) => d.slot === 'other') && (
            <Link to="/profile/other" className={headButton('outline')}>
              Other files
            </Link>
          )}
        </Panel>
      </div>
    </div>
  )
}
