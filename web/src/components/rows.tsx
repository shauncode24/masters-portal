// The calm, row-by-row style of the profile pages: a label, a value you can edit in place,
// and a quiet note on the right. Colours come only from theme.css classes.
import {
  useId,
  type InputHTMLAttributes,
  type ReactNode,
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

function Shell({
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
    <Shell id={id} label={label} hint={hint}>
      <input id={id} aria-describedby={hint ? `${id}-hint` : undefined} className={rowControl} {...props} />
    </Shell>
  )
}

export function RowText({
  label,
  hint,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; hint?: ReactNode }) {
  const id = useId()
  return (
    <Shell id={id} label={label} hint={hint}>
      <textarea id={id} rows={3} className={`${rowControl} py-2`} {...props} />
    </Shell>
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
