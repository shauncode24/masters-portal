import { EmptyState, Button } from '../../components/ui'
import { CircleAlert, CircleCheck, Clock, FileWarning, Settings2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { COMPACT, headButton, PageHead, Panel, Pill } from '../../components/layout'
import { attention, reviewCount, sectionsToCheck, type Attention } from '../../lib/attention'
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

/** Uploads are grouped by what they are about; a section not listed belongs to the last group. */
const GROUPS: { title: string; sections: string[] }[] = [
  { title: 'Academic', sections: ['school10', 'school12', 'bachelor', 'syllabus'] },
  { title: 'Tests', sections: ['tests', 'aps'] },
  { title: 'Identity', sections: ['personal'] },
]
const groupOf = (slot: string) => GROUPS.find((g) => g.sections.includes(sectionOf(slot)))?.title ?? 'Application documents'

type Filter = 'confirm' | 'missing' | 'expired' | 'uploaded'

export function Uploads({ profile }: { profile: Profile }) {
  const [filter, setFilter] = useState<Filter | null>(null)
  const rows = profile.uploads.map((upload) => {
    const files = profile.documents.filter((d) => d.slot === upload.slot && !d.superseded)
    const expired = profile.tests.some((t) => upload.slot === `test:${t.id}` && t.expired)
    const state = !upload.uploaded ? 'missing' : expired ? 'expired' : 'uploaded'
    return { upload, files, state } as const
  })
  const count = (s: string) => rows.filter((r) => r.state === s).length
  const all = attention(profile)
  const toConfirm = reviewCount(profile)

  // One row per section with something to check, opening it at the value.
  const checks: Attention[] = [...sectionsToCheck(profile)].map((section) => {
    const flags = all.filter((i) => i.kind === 'warning' && i.to === `/profile/${section}`).map((i) => i.detail)
    return {
      key: `check-${section}`,
      kind: 'warning',
      title: `${profile.sections.find((s) => s.key === section)?.label ?? section}: check the values`,
      detail: flags.join(' ') || 'Read from your document. Check them against the pages.',
      to: `/profile/${section}?review=1`,
      action: 'Review',
    }
  })
  const items = filter === 'confirm' ? checks : [...checks, ...all.filter((i) => i.kind !== 'warning')]
  const listed = filter && filter !== 'confirm' ? rows.filter((r) => r.state === filter) : rows
  const groups = [...GROUPS.map((g) => g.title), 'Application documents']
    .map((title) => ({ title, rows: listed.filter((r) => groupOf(r.upload.slot) === title) }))
    .filter((g) => g.rows.length)

  const showReview = !filter || filter === 'confirm'
  const showUploads = filter !== 'confirm'
  const columns = !filter && items.length ? 'lg:grid-cols-2' : ''
  const tiles: { value: Filter; label: string; count: number; note: string; tone: string }[] = [
    { value: 'confirm', label: 'To confirm', count: toConfirm, note: 'Read from your documents', tone: toConfirm ? '' : 'text-success' },
    { value: 'missing', label: 'Missing documents', count: count('missing'), note: `of ${rows.length} documents`, tone: count('missing') ? 'text-danger' : 'text-success' },
    { value: 'expired', label: 'Expired', count: count('expired'), note: 'Test results past their date', tone: count('expired') ? 'text-danger' : 'text-success' },
    { value: 'uploaded', label: 'Uploaded', count: count('uploaded'), note: 'In and current', tone: '' },
  ]

  return (
    <div className={`space-y-5 text-compact ${COMPACT}`}>
      <PageHead
        eyebrow="Your master record."
        title="Review queue"
        note="What needs your eyes: values to confirm, checks that failed, and documents that are missing or expired."
      >
        <Link to="/profile" className={headButton('outline')}>
          My Profile
        </Link>
      </PageHead>

      <div role="group" aria-label="Show only" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((tile) => (
          <button
            key={tile.value}
            type="button"
            aria-pressed={filter === tile.value}
            onClick={() => setFilter(filter === tile.value ? null : tile.value)}
            className={`min-w-0 space-y-1 rounded-lg border p-3 text-left ${filter === tile.value ? 'border-accent bg-accent/10' : 'border-border bg-surface-muted hover:border-border-strong'}`}
          >
            <span className="block text-xs text-text-muted">{tile.label}</span>
            <span className={`block font-serif text-2xl tabular-nums ${tile.tone}`}>{tile.count}</span>
            <span className="block text-xs text-text-muted">{tile.note}</span>
          </button>
        ))}
      </div>

      <div className={`grid items-start gap-5 ${columns}`}>
        {showReview && (
          <Panel title="Needs your review" aside={items.length ? `${items.length} open` : undefined} note="Work through these first.">
            {items.length ? (
              <ul className="divide-y divide-border">
                {items.map((item) => {
                  const Icon = ICON[item.kind]
                  return (
                    <li key={item.key} className="flex items-start gap-3 py-3">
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
        )}

        {showUploads && (
          <Panel title="Uploads" note="Every document the profile asks for." aside={`${count('uploaded')} of ${rows.length} uploaded`}>
            {groups.length ? (
              groups.map((group) => (
                <section key={group.title}>
                  <h3 className="pt-2 text-xs font-medium text-text-muted">{group.title}</h3>
                  <ul className="divide-y divide-border">
                    {group.rows.map(({ upload, files, state }) => (
                      <li key={upload.slot} className="flex items-center gap-3 py-3">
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
                </section>
              ))
            ) : (
              <EmptyState compact action={filter ? <Button variant="secondary" size="sm" onClick={() => setFilter(null)}>Show all</Button> : undefined}>
                {filter ? 'No document is in this group.' : 'Nothing to upload yet.'}
              </EmptyState>
            )}
            {profile.documents.some((d) => d.slot === 'other') && (
              <Link to="/profile/other" className={headButton('outline')}>
                Other files
              </Link>
            )}
          </Panel>
        )}
      </div>
    </div>
  )
}
