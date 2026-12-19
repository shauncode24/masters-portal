// The split screen around sign in, sign up and the other account pages: the form on the left,
// a short pitch with a worked example on the right. Colours come only from theme.css classes.
import { Check, FileText, Link2 } from 'lucide-react'
import { useId, type InputHTMLAttributes, type ReactNode } from 'react'
import { Link } from 'react-router'
import { APP_NAME } from '../lib/config'

export const linkClass = 'font-medium text-accent hover:underline underline-offset-2'

export function Logo() {
  return (
    <Link to="/" className="inline-flex items-center gap-2.5" aria-label={APP_NAME}>
      <span
        aria-hidden
        className="flex size-[27px] items-center justify-center rounded-md bg-text font-serif text-[15px] text-surface"
      >
        {APP_NAME.charAt(0)}
      </span>
      <span className="font-serif text-[15px] font-medium">{APP_NAME}</span>
    </Link>
  )
}

/** The pitch beside the form. Only from large screens up. */
function Pitch() {
  return (
    <aside
      aria-label={`About ${APP_NAME}`}
      className="hidden items-center border-l border-border bg-surface px-12 lg:flex"
    >
      <div className="w-full max-w-[400px] space-y-4">
        <h2 className="font-serif text-[30px] leading-[1.15] font-medium tracking-tight">
          Enter it once.
          <br />
          Use it for every application.
        </h2>
        <p className="text-[13px] leading-relaxed text-text-muted">
          One record of your marks, tests and documents, from the first marksheet to departure. US
          or Germany.
        </p>
        <div className="mt-8 space-y-3 rounded-lg border border-border bg-background px-4 py-4">
          <p className="text-[11px] text-text-muted">
            Example · TUM · M.Sc. Informatics · English requirement
          </p>
          <div className="space-y-0.5">
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-text-muted">IELTS 6.5 required</p>
              <span className="inline-flex items-center gap-1 rounded bg-success/12 px-2 py-0.5 text-[11px] font-medium text-success">
                <Check aria-hidden className="size-3" />
                Meets
              </span>
            </div>
            <p className="font-serif text-[26px] leading-tight">7.5</p>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border pt-3 text-[10px] text-text-muted">
            <span className="inline-flex items-center gap-1">
              <FileText aria-hidden className="size-3" />
              IELTS report · p.1
            </span>
            <span className="inline-flex items-center gap-1">
              <Link2 aria-hidden className="size-3" />
              tum.de · checked on the university site
            </span>
          </div>
        </div>
      </div>
    </aside>
  )
}

export function AuthLayout({
  title,
  subtitle,
  children,
}: {
  title: string
  subtitle?: ReactNode
  children: ReactNode
}) {
  return (
    <main className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(400px,36%)]">
      <div className="flex min-h-dvh flex-col bg-background px-6 pt-4 sm:px-11">
        <header>
          <Logo />
        </header>
        <div className="flex flex-1 items-center justify-center py-10">
          <section className="w-full max-w-[320px] space-y-5">
            <div className="space-y-2">
              <h1 className="font-serif text-[30px] leading-tight font-medium tracking-tight">
                {title}
              </h1>
              {subtitle && <p className="text-[13px] leading-snug text-text-muted">{subtitle}</p>}
            </div>
            {children}
          </section>
        </div>
        <footer className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 pb-4 text-[11px] text-text-muted">
          <nav aria-label="Legal" className="flex gap-4">
            <Link to="/privacy" className="hover:text-text">
              Privacy policy
            </Link>
            <Link to="/privacy#retention" className="hover:text-text">
              Data retention
            </Link>
          </nav>
          <span>Guidance here is never official advice.</span>
        </footer>
      </div>
      <Pitch />
    </main>
  )
}

export const authControl =
  'h-[34px] w-full rounded-md border border-border-strong bg-surface px-3 text-base text-text sm:text-[13px] ' +
  'placeholder:text-text-muted/70 hover:border-text-muted focus:border-accent'

/** A field in the auth column: a small label above (and an optional action beside it). */
export function AuthField({
  label,
  action,
  hint,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; action?: ReactNode; hint?: ReactNode }) {
  const id = useId()
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-xs text-text-muted">
          {label}
        </label>
        {action}
      </div>
      <input
        id={id}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className={authControl}
        {...props}
      />
      {hint && (
        <p id={`${id}-hint`} className="text-[11px] text-text-muted">
          {hint}
        </p>
      )}
    </div>
  )
}

export const authPrimary =
  'inline-flex h-11 w-full items-center justify-center gap-2 rounded-md border border-accent bg-accent text-xs font-semibold text-on-accent lg:h-9 ' +
  'hover:opacity-90 disabled:opacity-50'

export const authOutline =
  'inline-flex h-11 w-full items-center justify-center gap-2 rounded-md border border-border-strong bg-surface text-xs font-medium text-text lg:h-9 ' +
  'hover:bg-surface-muted disabled:opacity-50'

/** A line with a word in the middle, such as "or". */
export function Divider({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center gap-3 text-[11px] text-text-muted" role="separator">
      <span aria-hidden className="h-px flex-1 bg-border" />
      {children}
      <span aria-hidden className="h-px flex-1 bg-border" />
    </div>
  )
}
