// The pieces of the setup wizard: the frame with its footer, the upload box and the fields.
// Colours come only from theme.css classes.
import { Camera, FileText, LoaderCircle, Upload } from 'lucide-react'
import {
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react'
import { Notice } from '../../components/ui'
import { uploadDocument, useProfileChange, type Profile, type RecordType } from '../../lib/profile'

const ACCEPT = 'application/pdf,image/*,.heic,.heif'

export interface Nav {
  index: number
  first: boolean
  last: boolean
  back: () => void
  skip: () => void
  /** Moves on; at the last step it finishes the wizard. */
  next: () => void
}

/** One step: the heading, the content, and the Back / Skip / Continue row. */
export function StepFrame({
  eyebrow = 'Optional · type or upload',
  title,
  note,
  nav,
  dirty = false,
  saving = false,
  error,
  onSave,
  finishLabel = 'Finish',
  children,
}: {
  eyebrow?: string
  title: string
  note: ReactNode
  nav: Nav
  dirty?: boolean
  saving?: boolean
  error?: Error | null
  /** Called on Continue when something changed. A failure keeps the step open. */
  onSave?: () => Promise<unknown>
  finishLabel?: string
  children: ReactNode
}) {
  const [failed, setFailed] = useState<Error | null>(null)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (saving) return
    setFailed(null)
    try {
      if (dirty && onSave) await onSave()
    } catch (caught) {
      setFailed(caught instanceof Error ? caught : new Error('Could not save.'))
      return
    }
    nav.next()
  }

  const shown = failed ?? error
  return (
    <form
      onSubmit={submit}
      data-dirty={dirty}
      className="mx-auto w-full max-w-[506px] px-5 pt-10 pb-16 sm:pt-12"
    >
      <p className="text-xs text-text-muted">{eyebrow}</p>
      <h1 className="mt-1 font-serif text-[30px] leading-tight font-medium tracking-tight">
        {title}
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-text-muted">{note}</p>
      <div className="mt-6 space-y-6">{children}</div>
      {shown && (
        <div className="mt-5">
          <Notice tone="danger">{shown.message}</Notice>
        </div>
      )}
      <div className="mt-10 flex items-center justify-between gap-3 border-t border-border pt-6">
        {nav.first ? (
          <span />
        ) : (
          <button
            type="button"
            onClick={nav.back}
            className="inline-flex h-8 items-center rounded-md px-3 text-[13px] text-text-muted hover:text-text"
          >
            Back
          </button>
        )}
        <div className="flex items-center gap-2">
          {!nav.last && (
            <button
              type="button"
              onClick={nav.skip}
              className="inline-flex h-8 items-center rounded-md px-3 text-[13px] text-text-muted hover:text-text"
            >
              Skip
            </button>
          )}
          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-8 min-w-[83px] items-center justify-center gap-2 rounded-md border border-text bg-text px-4 text-[13px] font-semibold text-surface hover:opacity-90 disabled:opacity-60"
          >
            {saving && <LoaderCircle aria-hidden className="size-3.5 animate-spin" />}
            {nav.last ? finishLabel : 'Continue'}
          </button>
        </div>
      </div>
    </form>
  )
}

/**
 * The dashed upload box, with a line under it for each file: its name and what was read from it.
 * `ensure` creates what the file belongs to first (a test, a job) and returns its slot.
 */
export function DropZone({
  profile,
  slot,
  ensure,
  label,
  hidden,
}: {
  profile: Profile
  slot: string | null
  ensure?: () => Promise<string>
  label: string
  /** Hide the chosen files' lines, when the caller shows them in its own way. */
  hidden?: boolean
}) {
  const file = useRef<HTMLInputElement>(null)
  const camera = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const add = useProfileChange(async (chosen: File) => {
    const target = ensure ? await ensure() : slot
    if (!target) throw new Error('Nothing to attach this file to yet.')
    return uploadDocument(chosen, target)
  })
  const docs = slot ? profile.documents.filter((d) => d.slot === slot && !d.superseded) : []

  const pick = (event: ChangeEvent<HTMLInputElement>) => {
    const chosen = event.target.files?.[0]
    event.target.value = ''
    if (chosen) add.mutate(chosen)
  }
  const drop = (event: DragEvent) => {
    event.preventDefault()
    setOver(false)
    const chosen = event.dataTransfer.files[0]
    if (chosen) add.mutate(chosen)
  }
  const press = (event: KeyboardEvent) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      file.current?.click()
    }
  }

  return (
    <div>
      <input
        ref={file}
        type="file"
        hidden
        accept={ACCEPT}
        data-testid="file-input"
        onChange={pick}
      />
      <input
        ref={camera}
        type="file"
        hidden
        accept="image/*"
        capture="environment"
        data-testid="camera-input"
        onChange={pick}
      />
      <div
        role="button"
        tabIndex={0}
        aria-label={label}
        onClick={() => file.current?.click()}
        onKeyDown={press}
        onDragOver={(event) => {
          event.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={drop}
        className={`flex min-h-[139px] cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed px-4 py-6 text-center ${
          over ? 'border-accent bg-accent/10' : 'border-border-strong bg-surface'
        }`}
      >
        {add.isPending ? (
          <LoaderCircle aria-hidden className="size-4 animate-spin text-text-muted" />
        ) : (
          <Upload aria-hidden className="size-4 text-text-muted" />
        )}
        <p className="mt-1 text-xs font-medium">{add.isPending ? 'Uploading…' : label}</p>
        <p className="text-[10px] text-text-muted">PDF, JPG, PNG or HEIC · up to 20 MB</p>
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation()
            camera.current?.click()
          }}
          className="mt-1 inline-flex items-center gap-1 text-[10px] font-medium text-accent"
        >
          <Camera aria-hidden className="size-3" />
          Use phone camera
        </button>
      </div>
      {add.error && (
        <div className="mt-2">
          <Notice tone="danger">{add.error.message}</Notice>
        </div>
      )}
      {!hidden &&
        docs.map((doc) => {
          const filled = profile.provenance.filter((p) => p.document_id === doc.id).length
          return (
            <p
              key={doc.id}
              role={doc.extraction === 'queued' ? 'status' : undefined}
              className="mt-3 flex min-w-0 items-center gap-2 text-xs text-text-muted"
            >
              <FileText aria-hidden className="size-3.5 shrink-0" />
              <span className="truncate text-text">{doc.filename}</span>
              <span className="shrink-0">
                {doc.extraction === 'queued' ? (
                  <span className="inline-flex items-center gap-1 text-accent">
                    <LoaderCircle aria-hidden className="size-3 animate-spin" />
                    Reading…
                  </span>
                ) : doc.extraction === 'failed' ? (
                  '· could not be read, type it in'
                ) : filled > 0 ? (
                  <span className="text-accent">
                    · {filled} value{filled === 1 ? '' : 's'} filled in
                  </span>
                ) : doc.extraction === 'no_template' ? (
                  '· saved, not read automatically'
                ) : (
                  '· saved'
                )}
              </span>
            </p>
          )
        })}
    </div>
  )
}

/** The "or type it in" line. */
export function OrType({ children = 'or type it in' }: { children?: ReactNode }) {
  return (
    <div className="flex items-center gap-3 text-[11px] text-text-muted" role="separator">
      <span aria-hidden className="h-px flex-1 bg-border" />
      {children}
      <span aria-hidden className="h-px flex-1 bg-border" />
    </div>
  )
}

export const wizardControl =
  'h-8 w-full rounded-md border border-border-strong bg-surface px-3 text-base text-text sm:text-[13px] ' +
  'placeholder:text-text-muted/70 hover:border-text-muted focus:border-accent'

/** What a document supplied for one field, as a small line under it. */
export function Extracted({
  profile,
  type,
  id,
  field,
}: {
  profile: Profile
  type: RecordType
  id: string | undefined
  field: string
}) {
  const found = id
    ? profile.provenance.find(
        (p) =>
          p.record_type === type &&
          p.record_id === id &&
          p.field === field &&
          (p.source === 'extracted' || p.document_id !== null),
      )
    : undefined
  if (!found) return null
  return (
    <span className="text-[10px] text-accent">
      {found.confirmed ? 'Confirmed' : 'Extracted'}
      {found.page ? ` · p.${found.page}` : ''}
    </span>
  )
}

export function WField({
  label,
  note,
  className = '',
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; note?: ReactNode }) {
  const id = useId()
  return (
    <div className={`min-w-0 space-y-1.5 ${className}`}>
      <label htmlFor={id} className="block text-xs text-text-muted">
        {label}
      </label>
      <input id={id} autoComplete="off" className={wizardControl} {...props} />
      {note && <div className="min-h-3">{note}</div>}
    </div>
  )
}

export function WSelect({
  label,
  className = '',
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { label: string }) {
  const id = useId()
  return (
    <div className={`min-w-0 space-y-1.5 ${className}`}>
      <label htmlFor={id} className="block text-xs text-text-muted">
        {label}
      </label>
      <select id={id} className={wizardControl} {...props}>
        {children}
      </select>
    </div>
  )
}

/** Fields in two columns from small screens up. */
export function Fields({ children }: { children: ReactNode }) {
  return <div className="grid gap-x-3.5 gap-y-4 sm:grid-cols-2">{children}</div>
}
