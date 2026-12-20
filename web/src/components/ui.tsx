// Small shared building blocks. Colours come only from theme.css classes.
import { CircleAlert, CircleCheck, LoaderCircle, type LucideIcon, Inbox } from 'lucide-react'
import {
  useEffect,
  useId,
  useState,
  type ButtonHTMLAttributes,
  type ChangeEvent,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react'
import { normalizeUrl } from '../lib/url'
import { Input } from './Input'

const buttonStyles = {
  primary: 'bg-accent text-on-accent shadow-card',
  secondary: 'border border-border-strong bg-surface text-text',
  tertiary: 'text-accent',
  /** Opens a confirmation before something is removed. */
  dangerOutline: 'border border-danger bg-surface text-danger',
  /** The button that does the removing. */
  danger: 'bg-danger text-on-accent',
}

// Small buttons stay a full touch target below the desktop breakpoint.
const buttonSizes = {
  md: 'min-h-11 px-4 text-sm',
  sm: 'min-h-11 px-3 text-compact lg:min-h-9',
}

export const buttonClass = (variant: keyof typeof buttonStyles = 'primary', size: keyof typeof buttonSizes = 'md') =>
  'inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-opacity duration-150 ' +
  `hover:opacity-90 disabled:opacity-50 ${buttonSizes[size]} ${buttonStyles[variant]}`

export function Button({
  variant,
  size,
  busy,
  children,
  disabled,
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof buttonStyles
  size?: keyof typeof buttonSizes
  busy?: boolean
}) {
  return (
    <button
      type="button"
      {...props}
      disabled={disabled || busy}
      className={`${buttonClass(variant, size)} ${className}`}
    >
      {busy && <LoaderCircle aria-hidden className="size-4 animate-spin" />}
      {children}
    </button>
  )
}

export const controlClass =
  'min-h-11 w-full rounded-lg border border-border-strong bg-surface px-3 text-text placeholder:text-text-muted read-only:bg-surface-muted'

/** The hint and the error under a field. The error is read out when it appears. */
export function FieldNotes({ id, hint, error }: { id: string; hint?: string; error?: string }) {
  return (
    <>
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="flex items-start gap-1 text-xs text-danger">
          <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          {error}
        </p>
      )}
    </>
  )
}

/** What ties a control to the notes under it. */
export const describedBy = (id: string, hint?: string, error?: string) => ({
  'aria-invalid': error ? true : undefined,
  'aria-describedby': [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined,
})

export function Field({
  label,
  hint,
  error,
  labelClass = '',
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string; labelClass?: string }) {
  const id = useId()
  const notes = describedBy(id, hint, error)
  return (
    <div className="space-y-1">
      <label htmlFor={id} className={`block text-sm text-text-muted ${props.required ? 'required' : ''} ${labelClass}`}>
        {label}
      </label>
      <Input
        id={id}
        className={`${controlClass} aria-invalid:border-danger`}
        {...props}
        aria-describedby={notes['aria-describedby']}
        aria-invalid={notes['aria-invalid'] ?? props['aria-invalid']}
      />
      <FieldNotes id={id} hint={hint} error={error} />
    </div>
  )
}

/**
 * A web address field that takes it as people type it ("example.com", "www.example.com/a") and
 * writes the full https:// form when the field is left.
 */
export function UrlField({
  value,
  onChange,
  onBlur,
  hint,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { label: string; hint?: string }) {
  const typed = String(value ?? '')
  const invalid = typed.trim() !== '' && normalizeUrl(typed) === null
  return (
    <Field
      {...props}
      type="text"
      inputMode="url"
      autoCapitalize="none"
      spellCheck={false}
      value={value}
      aria-invalid={invalid || undefined}
      hint={
        invalid
          ? 'This does not look like a web address. Try example.com or https://example.com/page.'
          : hint
      }
      onChange={onChange}
      onBlur={(event) => {
        const full = normalizeUrl(event.target.value)
        if (full && full !== event.target.value) {
          onChange?.({ target: { value: full } } as ChangeEvent<HTMLInputElement>)
        }
        onBlur?.(event)
      }}
    />
  )
}

export function Card({
  title,
  children,
  className = '',
}: {
  title?: string
  children: ReactNode
  className?: string
}) {
  return (
    <section
      className={`min-w-0 space-y-4 rounded-2xl border border-border bg-surface p-4 shadow-card sm:p-6 ${className}`}
    >
      {title && <h2 className="text-base font-semibold">{title}</h2>}
      {children}
    </section>
  )
}

/**
 * Status is carried by the icon and the words, not by colour alone.
 * An error goes away as soon as the person changes something on the page (types, picks an
 * option, chooses a file), because it was about what they had entered before. `persistent`
 * keeps a warning that is a fact about the data, not about an attempt.
 */
export function Notice({
  tone,
  persistent,
  children,
}: {
  tone: 'success' | 'danger'
  persistent?: boolean
  children: ReactNode
}) {
  const [hidden, setHidden] = useState(false)
  useEffect(() => {
    if (tone !== 'danger' || persistent) return
    const edit = (event: Event) => {
      // A click only counts when it picks something, not when it presses a button.
      const target = event.target as Element | null
      if (event.type === 'click' && !target?.closest?.('[role="option"], [aria-pressed]')) return
      setHidden(true)
    }
    const events = ['input', 'change', 'click'] as const
    for (const name of events) document.addEventListener(name, edit, true)
    return () => {
      for (const name of events) document.removeEventListener(name, edit, true)
    }
  }, [tone, persistent])
  if (hidden) return null

  const Icon = tone === 'success' ? CircleCheck : CircleAlert
  return (
    <p role={tone === 'danger' ? 'alert' : 'status'} className="flex items-start gap-2 text-sm">
      <Icon
        aria-hidden
        className={`mt-0.5 size-4 shrink-0 ${tone === 'success' ? 'text-success' : 'text-danger'}`}
      />
      <span>{children}</span>
    </p>
  )
}

export function Loading({ label = 'Loading' }: { label?: string }) {
  return (
    <div role="status" className="flex justify-center p-8 text-text-muted">
      <LoaderCircle aria-hidden className="size-6 animate-spin" />
      <span className="sr-only">{label}</span>
    </div>
  )
}

export function ErrorState({ error, onRetry }: { error: Error; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 p-8 text-center">
      <Notice tone="danger">{error.message}</Notice>
      <Button variant="secondary" onClick={onRetry}>
        Try again
      </Button>
    </div>
  )
}

/** Every empty list: what goes there, and one thing to do about it. `compact` sits inside a panel. */
export function EmptyState({
  icon: Icon = Inbox,
  title,
  children,
  action,
  compact,
}: {
  icon?: LucideIcon
  title?: string
  children: ReactNode
  action?: ReactNode
  compact?: boolean
}) {
  if (compact) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-surface-muted p-3">
        <p className="flex min-w-0 items-start gap-2 text-compact text-text-muted">
          <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>{children}</span>
        </p>
        {action}
      </div>
    )
  }
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-border bg-surface px-4 py-12 text-center shadow-card">
      <Icon aria-hidden className="size-8 text-text-muted" />
      <h2 className="text-base font-semibold">{title}</h2>
      <p className="max-w-sm text-sm text-text-muted">{children}</p>
      {action}
    </div>
  )
}
