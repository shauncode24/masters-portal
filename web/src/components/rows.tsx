// The calm, row-by-row style of the profile pages: a label, a value you can edit in place,
// and a quiet note on the right. Colours come only from theme.css classes.
import { Plus } from 'lucide-react'
import {
  useId,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'

/** A visible box, so an empty value still shows where to type. */
export const rowControl =
  'min-h-9 w-full rounded-md border border-border-strong bg-surface px-2.5 text-base text-text ' +
  'placeholder:text-text-muted/70 hover:border-text-muted focus:border-accent'

export function SubHead({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="space-y-1">
      <h2 className="font-serif text-xl font-medium">{title}</h2>
      {children && <p className="text-[13px] text-text-muted">{children}</p>}
    </div>
  )
}

export function RowShell({
  id,
  label,
  hint,
  children,
}: {
  id: string
  label: string
  hint?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="grid gap-1.5 border-b border-border py-1.5 sm:grid-cols-[12rem_minmax(0,1fr)_8rem] sm:items-center sm:gap-6">
      <label htmlFor={id} className="text-sm text-text-muted">
        {label}
      </label>
      <div className="min-w-0">{children}</div>
      {hint ? (
        <p id={`${id}-hint`} className="text-xs text-text-muted sm:text-right">
          {hint}
        </p>
      ) : (
        <span className="hidden sm:block" />
      )}
    </div>
  )
}

export function RowField({
  label,
  hint,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: ReactNode }) {
  const id = useId()
  return (
    <RowShell id={id} label={label} hint={hint}>
      <input id={id} aria-describedby={hint ? `${id}-hint` : undefined} className={rowControl} {...props} />
    </RowShell>
  )
}

export function RowText({
  label,
  hint,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; hint?: ReactNode }) {
  const id = useId()
  return (
    <RowShell id={id} label={label} hint={hint}>
      <textarea id={id} rows={3} className={`${rowControl} py-2`} {...props} />
    </RowShell>
  )
}

/** One choice out of a few, shown side by side. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
}) {
  const id = useId()
  return (
    <div className="flex flex-wrap items-center gap-4">
      <span id={id} className="text-sm text-text-muted">
        {label}
      </span>
      <div
        role="radiogroup"
        aria-labelledby={id}
        className="flex flex-wrap gap-0.5 rounded-lg border border-border bg-surface-muted p-0.5"
      >
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={value === option.value}
            onClick={() => onChange(option.value)}
            className={`min-h-9 rounded-md px-4 text-sm transition-colors duration-150 ${
              value === option.value ? 'bg-surface font-medium text-text shadow-card' : 'text-text-muted'
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  )
}

export function RowSelect({
  label,
  hint,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { label: string; hint?: ReactNode }) {
  const id = useId()
  return (
    <RowShell id={id} label={label} hint={hint}>
      <select id={id} aria-describedby={hint ? `${id}-hint` : undefined} className={rowControl} {...props}>
        {children}
      </select>
    </RowShell>
  )
}

/** A row whose value is several controls side by side. */
export function RowGroup({
  label,
  hint,
  children,
}: {
  label: string
  hint?: ReactNode
  children: ReactNode
}) {
  const id = useId()
  return (
    <div className="grid gap-1.5 border-b border-border py-1.5 sm:grid-cols-[12rem_minmax(0,1fr)_8rem] sm:items-center sm:gap-6">
      <span id={id} className="text-sm text-text-muted">
        {label}
      </span>
      <div role="group" aria-labelledby={id} className="flex min-w-0 flex-wrap items-center gap-2">
        {children}
      </div>
      {hint ? (
        <p className="text-xs text-text-muted sm:text-right">{hint}</p>
      ) : (
        <span className="hidden sm:block" />
      )}
    </div>
  )
}

/** A quiet "+ Add ..." button. */
export function AddButton({ children, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...props}
      className="inline-flex min-h-10 items-center gap-2 rounded-md px-1 text-[13px] font-medium text-text-muted hover:text-text disabled:opacity-50"
    >
      <Plus aria-hidden className="size-4" />
      {children}
    </button>
  )
}

/** A value inside a table of editable rows. */
const cellControl =
  'min-h-9 w-full rounded-md border border-border-strong bg-surface px-2.5 text-base text-text ' +
  'hover:border-text-muted focus:border-accent'

export function Cell({
  label,
  value,
  onChange,
  align,
  wide,
  labelled,
  ...props
}: {
  label: string
  value: string
  onChange: (value: string) => void
  /** Right-align (numbers) once the row is a single line. */
  align?: boolean
  /** The container width from which the row is a single line: its label is then hidden. */
  wide?: 'xl' | '3xl'
  /** Keep the label visible even in a single line. */
  labelled?: boolean
  required?: boolean
  inputMode?: 'decimal' | 'numeric'
  pattern?: string
  type?: string
}) {
  return (
    <label className="block min-w-0">
      <span
        className={`text-xs text-text-muted ${
          labelled ? '' : wide === '3xl' ? '@3xl:sr-only' : '@xl:sr-only'
        }`}
      >
        {label}
      </span>
      <input
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={`${cellControl} ${align ? (wide === '3xl' ? '@3xl:text-right' : '@xl:text-right') : ''}`}
        {...props}
      />
    </label>
  )
}
