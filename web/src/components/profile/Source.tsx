// Where a value came from, and what the calculations have to say about it.
import { Check, CircleAlert, CircleCheck, FileText, TriangleAlert, X } from 'lucide-react'
import { api, call } from '../../lib/api'
import { dismissFlag, openFlags, useDismissed } from '../../lib/dismissed'
import { asInput, useProfileChange, type Calc, type Profile, type RecordType } from '../../lib/profile'
import { useViewer } from './viewerContext'

const chip = 'inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-xs'
const link = 'inline-flex min-h-11 items-center gap-1 px-1 text-xs font-medium text-accent'

/**
 * Shown for a record, or one field of it, when a document supplied the value.
 * Typed values have no chip.
 */
export function Source({
  profile,
  type,
  id,
  field,
  pending,
  compact,
}: {
  profile: Profile
  type: RecordType
  id: string | undefined
  field?: string
  /** For a whole record: shown only while something in it still needs confirming. */
  pending?: boolean
  /** In a table cell: icons for the actions, so the row stays short. */
  compact?: boolean
}) {
  const open = useViewer()
  const confirm = useProfileChange(() =>
    call(api.POST('/api/profile/confirm', { body: asInput({ record_type: type, record_id: id }) })),
  )
  const found = profile.provenance.filter(
    (p) =>
      p.record_type === type &&
      p.record_id === id &&
      (!field || p.field === field) &&
      // Extracted, or extracted and since edited.
      (p.source === 'extracted' || p.document_id !== null),
  )
  if (!found.length || (pending && found.every((p) => p.confirmed))) return null

  const invalid = found.some((p) => !p.valid)
  const confirmed = found.every((p) => p.confirmed)
  const from = found.find((p) => p.document_id)
  const action = compact
    ? 'inline-flex size-9 items-center justify-center rounded-lg text-accent'
    : link

  return (
    <span data-review={!confirmed || invalid || undefined} className={`flex flex-wrap items-center ${compact ? 'gap-1' : 'gap-2'}`}>
      <span className={chip}>
        {invalid ? (
          <TriangleAlert aria-hidden className="size-4 text-warning" />
        ) : (
          <CircleCheck
            aria-hidden
            className={`size-4 ${confirmed ? 'text-success' : 'text-text-muted'}`}
          />
        )}
        {confirmed ? 'Confirmed' : 'Extracted'}
        {invalid && ', check this'}
      </span>
      {from && (
        <button
          type="button"
          className={action}
          aria-label={compact ? 'View source' : undefined}
          title={compact ? 'View source' : undefined}
          onClick={() => open({ documentId: from.document_id!, page: from.page ?? 1 })}
        >
          <FileText aria-hidden className={compact ? 'size-4' : 'size-4'} />
          {!compact && 'View source'}
        </button>
      )}
      {!confirmed && !field && (
        <button
          type="button"
          className={action}
          aria-label={compact ? 'Confirm' : undefined}
          title={compact ? 'Confirm' : undefined}
          onClick={() => confirm.mutate()}
        >
          {compact ? <Check aria-hidden className="size-4" /> : pending ? 'Confirm all' : 'Confirm'}
        </button>
      )}
    </span>
  )
}

export function Flags({ calc, onDismiss }: { calc: Calc | null | undefined; onDismiss?: () => void }) {
  useDismissed()
  const shown = openFlags(calc?.flags)
  if (!shown.length) return null
  return (
    <ul data-review className="space-y-1">
      {shown.map((flag) => (
        <li key={flag.code + flag.message} className="flex items-center gap-2 text-sm">
          <CircleAlert aria-hidden className="size-4 shrink-0 text-warning" />
          <span className="min-w-0 flex-1">{flag.message}</span>
          <button
            type="button"
            aria-label={`Dismiss warning: ${flag.message}`}
            title="Dismiss"
            onClick={() => {
              dismissFlag(flag)
              onDismiss?.()
            }}
            className="flex size-11 shrink-0 items-center justify-center rounded-lg text-text-muted hover:text-text lg:size-8"
          >
            <X aria-hidden className="size-4" />
          </button>
        </li>
      ))}
    </ul>
  )
}

export function Figure({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <p className="text-sm">
      <span className="text-text-muted">{label}: </span>
      <span className="text-base font-semibold tabular-nums">{value ?? 'not available yet'}</span>
    </p>
  )
}
