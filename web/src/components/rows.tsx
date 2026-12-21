// The calm, row-by-row style of the profile pages: a label, a value you can edit in place,
// and a quiet note on the right. Colours come only from theme.css classes.
import { ChevronDown, Pencil, Plus } from 'lucide-react'
import {
  Children,
  isValidElement,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'

/** A visible box, so an empty value still shows where to type. */
export const rowControl =
  'min-h-11 lg:min-h-9 w-full rounded-md border border-border-strong bg-surface px-3 text-base text-text sm:text-sm ' +
  'placeholder:text-text-muted/70 hover:border-text-muted focus:border-accent'

export function SubHead({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="space-y-1">
      <h2 className="font-serif text-xl font-medium">{title}</h2>
      {children && <p className="text-compact text-text-muted">{children}</p>}
    </div>
  )
}

/**
 * A separate card for one part of a tab: a serif title, an optional note and action, and the
 * content. The title folds it away; the content stays mounted when folded.
 */
export function Panel({
  title,
  note,
  action,
  defaultOpen = true,
  tone,
  icon,
  children,
}: {
  title: string
  note?: ReactNode
  action?: ReactNode
  defaultOpen?: boolean
  /** `accent` tints the header, for the part that fills the rest from a document. */
  tone?: 'accent'
  icon?: ReactNode
  children: ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)
  const body = useId()
  const heading = (
    <span className="flex min-w-0 items-start gap-3 text-left">
      {icon}
      <span className="min-w-0 space-y-0.5">
        <span className="block font-serif text-lg font-medium leading-snug">{title}</span>
        {note && <span className="block text-compact text-text-muted">{note}</span>}
      </span>
    </span>
  )
  return (
    <section className="min-w-0 overflow-hidden rounded-2xl border border-border bg-surface">
      <div
        className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3 sm:flex-nowrap ${
          tone === 'accent' ? 'bg-accent/10' : 'bg-surface-muted'
        } ${open ? 'border-b border-border' : ''}`}
      >
        <button
          type="button"
          aria-expanded={open}
          aria-controls={body}
          onClick={() => setOpen(!open)}
          className="flex min-h-9 min-w-0 flex-1 items-center"
        >
          {heading}
        </button>
        {/* Using a control in the header shows what it changes. */}
        {action && (
          // On a phone it takes its own line, under the title and the fold button.
          <div onClick={() => setOpen(true)} className="max-sm:order-last max-sm:flex max-sm:basis-full max-sm:justify-end">
            {action}
          </div>
        )}
        {/* At the far end, after any action. The title button is the one keyboards and screen readers use. */}
        <button
          type="button"
          tabIndex={-1}
          aria-hidden
          onClick={() => setOpen(!open)}
          className="-mr-2 flex size-9 shrink-0 items-center justify-center text-text-muted"
        >
          <ChevronDown className={`size-4 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>
      <div id={body} hidden={!open} className="unfold px-4 py-2">
        {children}
      </div>
    </section>
  )
}

/** One headline figure with a label, for results such as a percentage or CGPA. */
export function StatTile({
  label,
  value,
  note,
  children,
}: {
  label: string
  value: ReactNode
  note?: ReactNode
  children?: ReactNode
}) {
  return (
    <div className="min-w-0 space-y-1 rounded-lg border border-border bg-surface-muted px-4 py-3">
      <p className="text-xs text-text-muted">{label}</p>
      <p className="font-serif text-3xl leading-tight tabular-nums">{value}</p>
      {note && <p className="text-xs text-text-muted">{note}</p>}
      {children}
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
    <div className="grid gap-2 border-b border-border py-2 sm:grid-cols-[12rem_minmax(0,1fr)_8rem] sm:items-center sm:gap-6">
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

/**
 * A field that shows its value as plain text with a small edit icon once it has one, and as a
 * box while it is empty or being edited. `show` is the text to display for the value.
 */
function useEditable(has: boolean) {
  const [editing, setEditing] = useState(false)
  const control = useRef<HTMLInputElement & HTMLTextAreaElement & HTMLSelectElement>(null)
  const boxed = !has || editing
  useEffect(() => {
    if (editing) control.current?.focus()
  }, [editing])
  return {
    boxed,
    control,
    edit: () => setEditing(true),
    // A box that has the focus stays a box, so typing the first character into an empty
    // field does not fold it into text and take the cursor away.
    focused: () => setEditing(true),
    // Leaving a filled field folds it back to text.
    done: () => setEditing(false),
  }
}

function Shown({
  id,
  label,
  text,
  onEdit,
  multiline,
}: {
  id: string
  label: string
  text: string
  onEdit: () => void
  multiline?: boolean
}) {
  return (
    <div className="flex min-h-9 items-center justify-start gap-2 py-2">
      <span
        id={id}
        className={`min-w-0 text-sm text-text ${multiline ? 'whitespace-pre-line' : 'break-words'}`}
      >
        {text}
      </span>
      <button
        type="button"
        aria-label={`Edit ${label}`} title={`Edit ${label}`}
        onClick={onEdit}
        className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-text-muted hover:bg-surface-muted hover:text-text"
      >
        <Pencil aria-hidden className="size-4" />
      </button>
    </div>
  )
}

const hasText = (value: unknown) => String(value ?? '').trim() !== ''

export function RowField({
  label,
  hint,
  onBlur,
  onFocus,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  label: string
  hint?: ReactNode
}) {
  const id = useId()
  const field = useEditable(hasText(props.value))
  const date = props.type === 'date' && hasText(props.value)
  const text = date ? dayText(String(props.value)) : String(props.value ?? '')
  return (
    <RowShell id={id} label={label} hint={hint}>
      {field.boxed ? (
        <input
          id={id}
          ref={field.control as React.RefObject<HTMLInputElement>}
          aria-describedby={hint ? `${id}-hint` : undefined}
          className={rowControl}
          onFocus={(event) => {
            onFocus?.(event)
            field.focused()
          }}
          onBlur={(event) => {
            onBlur?.(event)
            field.done()
          }}
          {...props}
        />
      ) : (
        <Shown id={id} label={label} text={text} onEdit={field.edit} />
      )}
    </RowShell>
  )
}

export function RowText({
  label,
  hint,
  onBlur,
  onFocus,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label: string
  hint?: ReactNode
}) {
  const id = useId()
  const field = useEditable(hasText(props.value))
  return (
    <RowShell id={id} label={label} hint={hint}>
      {field.boxed ? (
        <textarea
          id={id}
          ref={field.control as React.RefObject<HTMLTextAreaElement>}
          rows={3}
          className={`${rowControl} py-2`}
          onFocus={(event) => {
            onFocus?.(event)
            field.focused()
          }}
          onBlur={(event) => {
            onBlur?.(event)
            field.done()
          }}
          {...props}
        />
      ) : (
        <Shown id={id} label={label} text={String(props.value)} onEdit={field.edit} multiline />
      )}
    </RowShell>
  )
}

/** 2026-09-12 as 12 Sep 2026. */
function dayText(iso: string) {
  const [y, m, d] = iso.split('-').map(Number)
  if (!y || !m || !d) return iso
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

/** One choice out of a few, shown side by side. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  small,
}: {
  label: string
  value: T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
  small?: boolean
}) {
  const id = useId()
  return (
    <div className={`flex flex-wrap items-center ${small ? 'gap-2' : 'gap-4'}`}>
      <span id={id} className={`text-text-muted ${small ? 'text-xs' : 'text-sm'}`}>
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
            className={`rounded-md transition-colors duration-150 ${small ? 'min-h-9 px-2 text-xs lg:min-h-7' : 'min-h-9 px-4 text-sm'} ${
              value === option.value
                ? 'bg-surface font-medium text-text shadow-card'
                : 'text-text-muted'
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
  onBlur,
  onFocus,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & {
  label: string
  hint?: ReactNode
}) {
  const id = useId()
  // The text of the chosen option, or nothing when none is chosen (the empty choice).
  let chosen = ''
  Children.forEach(children, (child) => {
    if (isValidElement<{ value?: string; children?: ReactNode }>(child)) {
      const value = child.props.value ?? child.props.children
      if (String(value) === String(props.value) && hasText(props.value)) {
        chosen = String(child.props.children)
      }
    }
  })
  const field = useEditable(chosen !== '')
  return (
    <RowShell id={id} label={label} hint={hint}>
      {field.boxed ? (
        <select
          id={id}
          ref={field.control as React.RefObject<HTMLSelectElement>}
          aria-describedby={hint ? `${id}-hint` : undefined}
          className={rowControl}
          onFocus={(event) => {
            onFocus?.(event)
            field.focused()
          }}
          onBlur={(event) => {
            onBlur?.(event)
            field.done()
          }}
          {...props}
        >
          {children}
        </select>
      ) : (
        <Shown id={id} label={label} text={chosen} onEdit={field.edit} />
      )}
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
    <div className="grid gap-2 border-b border-border py-2 sm:grid-cols-[12rem_minmax(0,1fr)_8rem] sm:items-center sm:gap-6">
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
      className="inline-flex min-h-10 items-center gap-2 rounded-md px-1 text-compact font-medium text-text-muted hover:text-text disabled:opacity-50"
    >
      <Plus aria-hidden className="size-4" />
      {children}
    </button>
  )
}

/** A value inside a table of editable rows. */
const cellControl =
  'min-h-9 w-full rounded-md border border-border-strong bg-surface px-3 text-base text-text sm:text-sm ' +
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

/**
 * A table value that reads as plain text once it has one, and turns into a box on click.
 * Empty values stay boxed so there is somewhere to type.
 */
export function QuietCell({
  label,
  value,
  onChange,
  align,
  muted,
  ...props
}: {
  label: string
  value: string
  onChange: (value: string) => void
  align?: boolean
  muted?: boolean
  required?: boolean
  inputMode?: 'decimal' | 'numeric'
  pattern?: string
  type?: string
}) {
  const [editing, setEditing] = useState(false)
  if (value.trim() === '' || editing) {
    return (
      <input
        aria-label={label}
        placeholder={label}
        autoFocus={editing}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onFocus={() => setEditing(true)}
        onBlur={() => setEditing(false)}
        className={`${cellControl} placeholder:text-text-muted/60 ${align ? 'text-right' : ''}`}
        {...props}
      />
    )
  }
  return (
    <button
      type="button"
      aria-label={`Edit ${label}: ${value}`}
      onClick={() => setEditing(true)}
      className={`min-h-9 w-full min-w-0 break-words rounded-md px-3 py-2 text-sm hover:bg-surface-muted ${
        align ? 'text-right tabular-nums' : 'text-left'
      } ${muted ? 'text-text-muted' : 'text-text'}`}
    >
      {value}
    </button>
  )
}
