// Pieces the tabs of the programme page share.
import { ChevronDown, Plus, Trash2 } from 'lucide-react'
import { createContext, useContext, useState, type ReactNode } from 'react'
import { Button, Notice } from '../../../components/ui'
import type { ProgrammeDetail } from '../../../lib/planner'

export type Detail = ProgrammeDetail

/** Whether the blocks below can be folded away. */
export const Collapsible = createContext(false)

/** A titled block of a tab, with an optional note on the right. */
export function Block({
  title, aside, intro, help, defaultOpen = true, children,
}: { title: string; aside?: ReactNode; intro?: ReactNode; help?: ReactNode; defaultOpen?: boolean; children: ReactNode }) {
  const folds = useContext(Collapsible)
  const [open, setOpen] = useState(defaultOpen)
  const shown = !folds || open
  return (
    <section className="space-y-3 rounded-2xl border border-border bg-surface p-4 sm:px-6 sm:py-5 [&_input]:text-[13px] [&_select]:text-[13px] [&_textarea]:text-[13px] [&_input]:min-h-9 [&_select]:min-h-9 [&_label]:text-xs">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <div className="flex min-w-0 items-center gap-1">
            <h2 className="font-serif text-lg font-medium">
              {folds ? (
                <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-9 items-center text-left">
                  {title}
                </button>
              ) : title}
            </h2>
            {help}
          </div>
          <span className="ml-auto flex items-center gap-2">
            {aside && <span className="text-xs text-text-muted">{aside}</span>}
            {folds && (
              <button type="button" tabIndex={-1} aria-hidden onClick={() => setOpen(!open)} className="-mr-2 flex size-9 shrink-0 items-center justify-center text-text-muted">
                <ChevronDown className={`size-4 ${open ? 'rotate-180' : ''}`} />
              </button>
            )}
          </span>
        </div>
        {intro && shown && <p className="text-[13px] text-text-muted">{intro}</p>}
      </div>
      {/* Folded, not removed: what was typed inside stays. */}
      <div hidden={!shown} className="space-y-3">{children}</div>
    </section>
  )
}

export const empty = (text: string) => <p className="rounded-lg bg-surface-muted p-3 text-[13px] text-text-muted">{text}</p>

/** Label and value, one per line. */
export function Facts({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="grid gap-x-6 sm:grid-cols-2">
      {rows.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-3 border-b border-border py-2 text-[13px]">
          <dt className="shrink-0 text-text-muted">{k}</dt>
          <dd className="min-w-0 text-right break-words">{v ?? '—'}</dd>
        </div>
      ))}
    </dl>
  )
}

/** A button that opens a small form below it, and closes it again when it is done. */
export function Adder({
  label, children,
}: { label: string; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false)
  if (open) return <div className="rounded-xl border border-border-strong bg-background p-4">{children(() => setOpen(false))}</div>
  return (
    <button
      type="button"
      onClick={() => setOpen(true)}
      className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-dashed border-border-strong px-3 text-[13px] font-medium text-accent"
    >
      <Plus aria-hidden className="size-4" /> {label}
    </button>
  )
}

export function FormActions({
  busy, error, label, onCancel,
}: { busy: boolean; error: Error | null; label: string; onCancel: () => void }) {
  return (
    <div className="space-y-2 sm:col-span-2">
      {error && <Notice tone="danger">{error.message}</Notice>}
      <div className="flex gap-2">
        <Button type="submit" busy={busy}>{label}</Button>
        <Button variant="secondary" onClick={onCancel}>Cancel</Button>
      </div>
    </div>
  )
}

export function Remove({ label, onConfirm, ask }: { label: string; onConfirm: () => void; ask?: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={() => (ask === undefined || window.confirm(ask)) && onConfirm()}
      className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-text-muted hover:text-danger"
    >
      <Trash2 aria-hidden className="size-4" />
    </button>
  )
}

/** A small select that saves as soon as it changes. */
export function InlineSelect<T extends string>({
  label, value, options, onChange, disabled,
}: { label: string; value: T; options: readonly { value: T; label: string }[]; onChange: (value: T) => void; disabled?: boolean }) {
  return (
    <select
      aria-label={label}
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value as T)}
      className="min-h-9 rounded-lg border border-border-strong bg-surface px-2 text-[13px] disabled:opacity-60"
    >
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  )
}

export function useFieldState<T extends Record<string, string>>(start: T) {
  const [draft, setDraft] = useState(start)
  const field = (key: keyof T) => ({
    value: draft[key],
    onChange: (event: { target: { value: string } }) => setDraft((d) => ({ ...d, [key]: event.target.value })),
  })
  return { draft, field, reset: () => setDraft(start) }
}
