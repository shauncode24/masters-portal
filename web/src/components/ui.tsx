// Small shared building blocks. Colours come only from theme.css classes.
import { CircleAlert, CircleCheck, LoaderCircle, type LucideIcon } from 'lucide-react'
import { useId, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react'

const buttonStyles = {
  primary: 'bg-accent text-on-accent shadow-card',
  secondary: 'border border-border-strong bg-surface text-text',
  danger: 'bg-danger text-on-accent',
}

export const buttonClass = (variant: keyof typeof buttonStyles = 'primary') =>
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium ' +
  `transition-opacity duration-150 hover:opacity-90 disabled:opacity-50 ${buttonStyles[variant]}`

export function Button({
  variant,
  busy,
  children,
  disabled,
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof buttonStyles
  busy?: boolean
}) {
  return (
    <button
      type="button"
      {...props}
      disabled={disabled || busy}
      className={`${buttonClass(variant)} ${className}`}
    >
      {busy && <LoaderCircle aria-hidden className="size-4 animate-spin" />}
      {children}
    </button>
  )
}

export const controlClass =
  'min-h-11 w-full rounded-lg border border-border-strong bg-surface px-3 text-text placeholder:text-text-muted read-only:bg-surface-muted'

export function Field({
  label,
  hint,
  labelClass = '',
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; labelClass?: string }) {
  const id = useId()
  return (
    <div className="space-y-1">
      <label htmlFor={id} className={`block text-sm text-text-muted ${labelClass}`}>
        {label}
      </label>
      <input
        id={id}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className={controlClass}
        {...props}
      />
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-text-muted">
          {hint}
        </p>
      )}
    </div>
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

/** Status is carried by the icon and the words, not by colour alone. */
export function Notice({ tone, children }: { tone: 'success' | 'danger'; children: ReactNode }) {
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

export function EmptyState({
  icon: Icon,
  title,
  children,
  action,
}: {
  icon: LucideIcon
  title: string
  children: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-border bg-surface px-4 py-12 text-center shadow-card">
      <Icon aria-hidden className="size-8 text-text-muted" />
      <h2 className="text-base font-semibold">{title}</h2>
      <p className="max-w-sm text-sm text-text-muted">{children}</p>
      {action}
    </div>
  )
}
