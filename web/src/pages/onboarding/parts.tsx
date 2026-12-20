// The pieces of the setup wizard: the frame with its footer, the upload box and the fields.
// Colours come only from theme.css classes.
import { Camera, Check, ChevronDown, FileText, LoaderCircle, ScanText, X } from 'lucide-react'
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { Notice } from '../../components/ui'
import { fileProblem, uploadDocument, useProfileChange, type Profile, type RecordType } from '../../lib/profile'

const ACCEPT = 'application/pdf,image/*,.heic,.heif'

export interface Nav {
  index: number
  first: boolean
  last: boolean
  back: () => void
  skip: () => void
  /** What skipping this step leaves out. */
  skipNote?: string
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
      // Any edit (typing, choosing a file) withdraws the last error.
      onChange={() => failed && setFailed(null)}
      data-dirty={dirty}
      className="mx-auto w-full max-w-[506px] px-5 pt-5 pb-6 sm:pt-6"
    >
      <p className="mb-2 text-xs text-text-muted">{eyebrow}</p>
      <h1 className="font-serif text-2xl leading-tight font-medium tracking-tight">
        {title}
      </h1>
      <p className="mt-2 text-compact leading-snug text-text-muted">{note}</p>
      <div className="mt-4 space-y-4">{children}</div>
      {shown && (
        <div className="mt-5">
          <Notice tone="danger">{shown.message}</Notice>
        </div>
      )}
      <div className="mt-5 flex items-center justify-between gap-3 border-t border-border pt-4">
        {nav.first ? (
          <span />
        ) : (
          <button
            type="button"
            onClick={nav.back}
            className="inline-flex h-11 items-center rounded-md px-3 text-compact text-text-muted hover:text-text lg:h-8"
          >
            Back
          </button>
        )}
        <div className="flex items-center gap-2">
          {!nav.last && (
            <button
              type="button"
              onClick={nav.skip}
              className="inline-flex h-11 items-center rounded-md px-3 text-compact text-text-muted hover:text-text lg:h-8"
            >
              Skip
            </button>
          )}
          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-11 min-w-[83px] items-center justify-center gap-2 rounded-md border border-accent bg-accent px-4 text-compact font-semibold text-on-accent hover:opacity-90 disabled:opacity-60 lg:h-8"
          >
            {saving && <LoaderCircle aria-hidden className="size-4 animate-spin" />}
            {nav.last ? finishLabel : 'Continue'}
          </button>
        </div>
      </div>
      {!nav.last && nav.skipNote && <p className="mt-2 text-right text-xs text-text-muted">{nav.skipNote}</p>}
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
  onPick,
  picked,
}: {
  profile: Profile
  slot: string | null
  ensure?: () => Promise<string>
  label: string
  /** Hands the chosen file to the caller instead of uploading it. */
  onPick?: (file: File) => void
  /** The file chosen so far, in that mode. */
  picked?: File | null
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
    if (chosen) take(chosen)
  }
  const [problem, setProblem] = useState<string | null>(null)
  const take = (chosen: File) => {
    const wrong = fileProblem(chosen)
    setProblem(wrong)
    if (wrong) return
    if (onPick) onPick(chosen)
    else add.mutate(chosen)
  }
  const drop = (event: DragEvent) => {
    event.preventDefault()
    setOver(false)
    const chosen = event.dataTransfer.files[0]
    if (chosen) take(chosen)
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
        className={`cursor-pointer rounded-lg border border-dashed px-4 py-3 ${
          over ? 'border-accent bg-accent/20' : 'border-accent/30 bg-accent/10'
        }`}
      >
        <div className="flex items-start gap-3">
          {add.isPending ? (
            <LoaderCircle aria-hidden className="mt-1 size-5 shrink-0 animate-spin text-accent" />
          ) : (
            <ScanText aria-hidden className="mt-1 size-5 shrink-0 text-accent" />
          )}
          <div className="min-w-0 space-y-0.5">
            <p className="font-serif text-lg font-medium leading-snug">
              {add.isPending ? 'Uploading…' : label}
            </p>
            <p className="text-compact text-text-muted">PDF, JPG, PNG or HEIC · up to 20 MB</p>
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation()
                camera.current?.click()
              }}
              className="inline-flex min-h-7 items-center gap-1 text-xs font-medium text-accent"
            >
              <Camera aria-hidden className="size-4" />
              Use phone camera
            </button>
          </div>
        </div>
      </div>
      {(problem || add.error) && (
        <div className="mt-2">
          <Notice tone="danger">{problem ?? add.error?.message}</Notice>
        </div>
      )}
      {picked && (
        <p className="mt-2 flex min-w-0 items-center gap-2 text-xs text-text-muted">
          <FileText aria-hidden className="size-4 shrink-0" />
          <span className="truncate text-text">{picked.name}</span>
          <span className="shrink-0 text-accent">· ready to add</span>
        </p>
      )}
      {!hidden &&
        docs.map((doc) => {
          const filled = profile.provenance.filter((p) => p.document_id === doc.id).length
          return (
            <p
              key={doc.id}
              role={doc.extraction === 'queued' ? 'status' : undefined}
              className="mt-2 flex min-w-0 items-center gap-2 text-xs text-text-muted"
            >
              <FileText aria-hidden className="size-4 shrink-0" />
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
    <div className="flex items-center gap-3 text-xs text-text-muted" role="separator">
      <span aria-hidden className="h-px flex-1 bg-border" />
      {children}
      <span aria-hidden className="h-px flex-1 bg-border" />
    </div>
  )
}

export const wizardControl =
  'h-8 w-full rounded-md border border-border-strong bg-surface px-3 text-base text-text sm:text-compact ' +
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
    <span className="text-xs text-accent">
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
    <div className={`min-w-0 space-y-2 ${className}`}>
      <label htmlFor={id} className="block text-xs text-text-muted">
        {label}
      </label>
      <input id={id} autoComplete="off" className={wizardControl} {...props} />
      {note && <div className="empty:hidden">{note}</div>}
    </div>
  )
}

/** Fields in two columns from small screens up. */
export function Fields({ children, three }: { children: ReactNode; three?: boolean }) {
  return (
    <div className={`grid gap-x-4 gap-y-3 ${three ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
      {children}
    </div>
  )
}

export interface Option {
  value: string
  label: string
}

/** A select drawn to match the fields: a button that opens a list of options. */
export function Dropdown({
  label,
  value,
  options,
  onChange,
  placeholder = 'Choose',
  className = '',
  hideLabel,
}: {
  label: string
  value: string
  options: Option[]
  onChange: (value: string) => void
  placeholder?: string
  className?: string
  hideLabel?: boolean
}) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  const chosen = options.find((o) => o.value === value)

  useEffect(() => {
    if (!open) return
    const away = (event: PointerEvent) => !box.current?.contains(event.target as Node) && setOpen(false)
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [open])

  function press(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      // Only the list closes, not a dialog around it.
      if (open) {
        event.preventDefault()
        event.stopPropagation()
      }
      return setOpen(false)
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!open) {
        setActive(Math.max(0, options.findIndex((o) => o.value === value)))
        return setOpen(true)
      }
      const step = event.key === 'ArrowDown' ? 1 : -1
      setActive((active + step + options.length) % options.length)
    } else if ((event.key === 'Enter' || event.key === ' ') && open) {
      event.preventDefault()
      onChange(options[active].value)
      setOpen(false)
    }
  }

  return (
    <div ref={box} className={`relative min-w-0 space-y-2 ${className}`}>
      <span id={`${id}-label`} className={hideLabel ? 'sr-only' : 'block text-xs text-text-muted'}>
        {label}
      </span>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby={`${id}-label ${id}`}
        id={id}
        onClick={() => {
          setActive(Math.max(0, options.findIndex((o) => o.value === value)))
          setOpen(!open)
        }}
        onKeyDown={press}
        className={`${wizardControl} flex items-center justify-between gap-2 text-left`}
      >
        <span className={`truncate ${chosen ? '' : 'text-text-muted/70'}`}>
          {chosen?.label ?? placeholder}
        </span>
        <ChevronDown aria-hidden className={`size-4 shrink-0 text-text-muted ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <ul
          role="listbox"
          aria-labelledby={`${id}-label`}
          className="absolute z-20 mt-1 max-h-60 w-full min-w-40 overflow-auto rounded-md border border-border-strong bg-surface py-1 shadow-card"
        >
          {options.map((option, i) => (
            <li
              key={option.value}
              role="option"
              aria-selected={option.value === value}
              onPointerEnter={() => setActive(i)}
              onClick={() => {
                onChange(option.value)
                setOpen(false)
              }}
              className={`flex cursor-pointer items-center justify-between gap-2 px-3 py-2 text-compact ${
                i === active ? 'bg-surface-muted' : ''
              }`}
            >
              <span className="truncate">{option.label}</span>
              {option.value === value && <Check aria-hidden className="size-4 shrink-0 text-accent" />}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** A saved entry in a list, with its details and what can be done to it. */
export function EntryRow({
  title,
  detail,
  active,
  onEdit,
  onRemove,
}: {
  title: string
  detail?: string
  active?: boolean
  onEdit?: () => void
  onRemove: () => void
}) {
  return (
    <li
      className={`flex items-center gap-3 rounded-lg border bg-surface px-3 py-2 ${
        active ? 'border-accent' : 'border-border'
      }`}
    >
      <Check aria-hidden className="size-4 shrink-0 text-success" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-compact font-medium">{title}</p>
        {detail && <p className="truncate text-xs text-text-muted">{detail}</p>}
      </div>
      {onEdit && (
        <button type="button" onClick={onEdit} className="text-xs font-medium text-accent">
          Edit
        </button>
      )}
      <button
        type="button"
        aria-label={`Remove ${title}`} title={`Remove ${title}`}
        onClick={onRemove}
        className="inline-flex size-7 items-center justify-center rounded-md text-text-muted hover:text-danger"
      >
        <X aria-hidden className="size-4" />
      </button>
    </li>
  )
}
