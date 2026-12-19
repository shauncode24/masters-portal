// Form pieces shared by the profile screens.
import { Trash2 } from 'lucide-react'
import {
  useId,
  useState,
  type FormEvent,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'
import { Button, controlClass, describedBy, FieldNotes, Notice } from './ui'

/**
 * A working copy of something from the server. It follows the server until the user
 * types; after that a change on the server is reported instead of applied.
 */
export function useDraft<T>(server: T) {
  const latest = JSON.stringify(server)
  const [state, setState] = useState<{ base: string | null; draft: T }>({
    base: latest,
    draft: server,
  })
  const dirty = state.base !== null && JSON.stringify(state.draft) !== state.base
  if (state.base !== latest && !dirty) setState({ base: latest, draft: server })

  return {
    draft: state.draft,
    set: (patch: Partial<T>) =>
      setState((current) => ({ ...current, draft: { ...current.draft, ...patch } })),
    dirty,
    stale: dirty && state.base !== latest,
    /** Take whatever the server says next, after a save. */
    accept: () => setState((current) => ({ ...current, base: null })),
    reset: () => setState({ base: latest, draft: server }),
  }
}

/** Whether any form on screen holds changes that have not been saved. */
export const hasUnsavedChanges = () => Boolean(document.querySelector('form[data-dirty="true"]'))

export function Form({
  draft,
  onSave,
  saving,
  saved,
  error,
  children,
  label = 'Save',
  actions,
}: {
  draft: { dirty: boolean; stale: boolean; reset: () => void }
  onSave: () => void
  saving: boolean
  saved: boolean
  error: Error | null
  children: ReactNode
  label?: string
  actions?: ReactNode
}) {
  function submit(event: FormEvent) {
    event.preventDefault()
    // "Save changes" in the page header submits without going through the button below.
    if (!draft.stale && !saving) onSave()
  }

  return (
    <form onSubmit={submit} data-dirty={draft.dirty} className="space-y-4">
      {children}
      {draft.stale && (
        <div className="flex flex-wrap items-center gap-2">
          <Notice tone="danger">
            New values arrived while you were typing. Load them before saving; your unsaved changes
            will be lost.
          </Notice>
          <Button variant="secondary" onClick={draft.reset}>
            Load new values
          </Button>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        {(draft.dirty || saving) && (
          <Button type="submit" busy={saving} disabled={draft.stale}>
            {label}
          </Button>
        )}
        {actions}
        {saved && !draft.dirty && <Notice tone="success">Saved.</Notice>}
        {draft.dirty && <span className="text-xs text-text-muted">Not saved yet</span>}
      </div>
      {error && <Notice tone="danger">{error.message}</Notice>}
    </form>
  )
}

/** A value that is fixed, shown as text with no control: the country follows the toggle. */
export function FixedField({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-1">
      <span className="block text-sm text-text-muted">{label}</span>
      <p className="flex min-h-11 items-center rounded-lg border border-border bg-surface-muted px-3 text-sm">{value}</p>
    </div>
  )
}

export function Select({
  label,
  hint,
  error,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { label: string; hint?: string; error?: string }) {
  const id = useId()
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm text-text-muted">
        {label}
      </label>
      <select id={id} className={`${controlClass} aria-invalid:border-danger`} {...describedBy(id, hint, error)} {...props}>
        {children}
      </select>
      <FieldNotes id={id} hint={hint} error={error} />
    </div>
  )
}

export function TextArea({
  label,
  error,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; error?: string }) {
  const id = useId()
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm text-text-muted">
        {label}
      </label>
      <textarea id={id} rows={3} className={`${controlClass} py-2 aria-invalid:border-danger`} {...describedBy(id, undefined, error)} {...props} />
      <FieldNotes id={id} error={error} />
    </div>
  )
}

export function Checkbox({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <label className="flex min-h-11 items-center gap-2 text-sm">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="size-5 accent-[var(--accent)]"
      />
      {label}
    </label>
  )
}

export function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="inline-flex size-10 items-center justify-center rounded-lg text-text-muted hover:text-danger"
    >
      <Trash2 aria-hidden className="size-5" />
    </button>
  )
}

export const grid = 'grid gap-3 sm:grid-cols-2'

/** Submits every form on the page that holds unsaved changes. */
export function saveAll() {
  for (const form of document.querySelectorAll<HTMLFormElement>('form[data-dirty="true"]')) {
    form.requestSubmit()
    // A closed panel cannot show the browser's own message.
    if (!form.checkValidity() && form.closest('[hidden]')) {
      window.alert('A closed section has a missing or wrong value. Open it and check.')
    }
  }
}

const OTHER = '__other__'

/**
 * A choice from a short list, styled like every other select, with "Other" to type your own.
 * The value is plain text, so anything typed earlier still shows.
 */
export function ChoiceField({
  label,
  options,
  value,
  onChange,
  placeholder,
  hint,
  error,
}: {
  label: string
  options: readonly string[]
  value: string
  onChange: (event: { target: { value: string } }) => void
  placeholder?: string
  hint?: string
  error?: string
}) {
  const id = useId()
  // Picking "Other" with nothing typed yet has to survive until something is typed.
  const [typing, setTyping] = useState(false)
  const custom = typing || (value !== '' && !options.includes(value))
  const set = (v: string) => onChange({ target: { value: v } })
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm text-text-muted">
        {label}
      </label>
      <select
        id={id}
        className={`${controlClass} aria-invalid:border-danger`}
        {...describedBy(id, hint, error)}
        value={custom ? OTHER : value}
        onChange={(event) => {
          const next = event.target.value
          setTyping(next === OTHER)
          set(next === OTHER ? '' : next)
        }}
      >
        <option value="">Not set</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
        <option value={OTHER}>Other…</option>
      </select>
      {custom && (
        <input
          aria-label={`${label}, other`}
          className={controlClass}
          value={value}
          placeholder={placeholder}
          autoFocus={typing && value === ''}
          onChange={(event) => set(event.target.value)}
        />
      )}
      <FieldNotes id={id} hint={hint} error={error} />
    </div>
  )
}
