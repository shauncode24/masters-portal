// Page layout pieces that follow the designs. Colours come only from theme.css classes.
import type { ReactNode } from 'react'
import { useWide } from '../lib/useWide'
import { CountryToggle } from './CountryToggle'

/** The large title of a page with its actions. `country` adds the US / Germany switch. */
export function PageHeader({
  title,
  country,
  children,
}: {
  title: string
  country?: boolean
  children?: ReactNode
}) {
  // On desktop the switch lives in the top bar.
  const wide = useWide()
  return (
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="min-w-0 break-words text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
      {((country && !wide) || children) && (
        <div className="flex flex-wrap items-center gap-2">
          {country && !wide && <CountryToggle />}
          {children}
        </div>
      )}
    </header>
  )
}

/** The header of the dashboard and the profile: the same markup, so the two always match. */
export function PageHead({
  eyebrow,
  title,
  note,
  children,
}: {
  eyebrow: ReactNode
  title: ReactNode
  note: ReactNode
  children?: ReactNode
}) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
      <div className="min-w-0 space-y-2">
        <p className="text-xs text-text-muted">{eyebrow}</p>
        <h1 className="font-serif text-2xl font-medium tracking-tight sm:text-[28px]">{title}</h1>
        <p className="text-[13px] text-text-muted">{note}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </header>
  )
}

const HEAD_BUTTONS = {
  ghost: 'border border-transparent text-text-muted hover:text-text',
  outline: 'border border-border-strong bg-surface',
  dark: 'border border-text bg-text text-surface',
}

/** Buttons in that header. */
export const headButton = (variant: keyof typeof HEAD_BUTTONS) =>
  `inline-flex min-h-9 items-center gap-2 rounded-md px-3 text-[13px] font-medium ${HEAD_BUTTONS[variant]}`

/** A wide column with a narrow one beside it, stacked when there is no room. */
export function Split({ children, aside }: { children: ReactNode; aside: ReactNode }) {
  return (
    <div className="@container">
      <div className="grid items-start gap-6 @3xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-6">{children}</div>
        <div className="min-w-0 space-y-6">{aside}</div>
      </div>
    </div>
  )
}

const TONES = {
  success: 'bg-success/12 text-success',
  warning: 'bg-warning/15 text-warning',
  danger: 'bg-danger/12 text-danger',
  accent: 'bg-accent/12 text-accent',
  neutral: 'bg-surface-muted text-text-muted',
}

/** A short status. The words carry the meaning; the colour only helps. */
export function Pill({ tone = 'neutral', children }: { tone?: keyof typeof TONES; children: ReactNode }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-xs font-medium ${TONES[tone]}`}
    >
      {children}
    </span>
  )
}

export function Progress({ value }: { value: number }) {
  // Decoration: the figure beside it says the same.
  return (
    <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-border">
      <div
        className="h-full rounded-full bg-accent"
        style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
      />
    </div>
  )
}

export function Stat({
  title,
  value,
  note,
  progress,
}: {
  title: string
  value: ReactNode
  note: ReactNode
  progress?: number
}) {
  return (
    <section className="min-w-0 space-y-2 rounded-2xl border border-border bg-surface p-4 shadow-card sm:p-6">
      <h2 className="text-base font-semibold">{title}</h2>
      <p className="text-3xl font-bold tabular-nums">{value}</p>
      <p className="text-sm text-text-muted">{note}</p>
      {progress !== undefined && <Progress value={progress} />}
    </section>
  )
}

export interface StepItem {
  key: string
  label: string
  detail?: string
  done: boolean
  current?: boolean
  onClick?: () => void
}

/** Circles on a line, as used for the route and the guided setup. */
export function Stepper({ items, label }: { items: StepItem[]; label: string }) {
  return (
    <ol aria-label={label} className="flex overflow-x-auto pb-1">
      {items.map((item) => {
        const content = (
          <>
            <span aria-hidden className="flex items-center">
              <span
                className={`size-4 shrink-0 rounded-full border-2 ${
                  item.done ? 'border-accent' : 'border-border-strong'
                } ${item.current ? 'bg-accent' : 'bg-surface'}`}
              />
              <span className={`h-0.5 flex-1 ${item.done ? 'bg-accent' : 'bg-border-strong'}`} />
            </span>
            <span className="mt-2 block pr-3 text-sm font-semibold whitespace-nowrap">{item.label}</span>
            {item.detail && (
              <span className="block pr-3 text-sm text-text-muted whitespace-nowrap">{item.detail}</span>
            )}
          </>
        )
        return (
          <li key={item.key} aria-current={item.current ? 'step' : undefined} className="min-w-max flex-1">
            {item.onClick ? (
              <button type="button" onClick={item.onClick} className="block min-h-11 w-full py-1 text-left">
                {content}
              </button>
            ) : (
              <div className="py-1">{content}</div>
            )}
          </li>
        )
      })}
    </ol>
  )
}

/** Rows of "name ... value" separated by lines. */
export function Rows({ children }: { children: ReactNode }) {
  return <ul className="divide-y divide-border border-b border-border">{children}</ul>
}

export function Row({ label, children }: { label: ReactNode; children?: ReactNode }) {
  return (
    <li className="flex min-h-12 flex-wrap items-center justify-between gap-3 py-2 text-sm">
      <span className="min-w-0 break-words">{label}</span>
      {children}
    </li>
  )
}

/** A table that turns into one block per row on phones. */
export function Table({
  columns,
  rows,
  empty,
}: {
  columns: string[]
  rows: { key: string; cells: ReactNode[] }[]
  empty?: string
}) {
  if (!rows.length && empty) return <p className="text-sm text-text-muted">{empty}</p>
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm max-sm:block">
        <thead className="bg-surface-muted text-xs text-text-muted max-sm:hidden">
          <tr>
            {columns.map((column) => (
              <th key={column} scope="col" className="px-3 py-3 font-medium">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="max-sm:block">
          {rows.map((row) => (
            <tr key={row.key} className="border-b border-border max-sm:block max-sm:py-2">
              {row.cells.map((cell, index) => (
                <td
                  key={columns[index]}
                  data-label={columns[index]}
                  className="px-3 py-3 max-sm:flex max-sm:items-center max-sm:justify-between max-sm:gap-3 max-sm:px-0 max-sm:py-1 max-sm:before:text-text-muted max-sm:before:content-[attr(data-label)]"
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/**
 * A clearly bounded section: a header strip with a title, a line of explanation and an optional
 * control on the right, then the content. Used by the dashboard-style pages.
 */
export function Panel({
  title,
  note,
  aside,
  children,
}: {
  title: string
  note?: ReactNode
  aside?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="min-w-0 overflow-hidden rounded-2xl border border-border bg-surface">
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 border-b border-border bg-surface-muted/60 px-4 py-3">
        <div className="min-w-0">
          <h2 className="font-serif text-base font-medium">{title}</h2>
          {note && <p className="text-xs text-text-muted">{note}</p>}
        </div>
        {aside && <div className="shrink-0 text-xs text-text-muted">{aside}</div>}
      </header>
      <div className="space-y-3 p-4">{children}</div>
    </section>
  )
}

/** A small boxed figure: a label, a large value and a line beneath. */
export function Tile({
  label,
  value,
  note,
  tone,
  children,
}: {
  label: string
  value: ReactNode
  note?: ReactNode
  tone?: 'danger' | 'success'
  children?: ReactNode
}) {
  return (
    <div className="min-w-0 space-y-1 rounded-xl border border-border bg-surface-muted p-3">
      <p className="text-xs text-text-muted">{label}</p>
      <p className={`font-serif text-2xl tabular-nums ${tone === 'danger' ? 'text-danger' : tone === 'success' ? 'text-success' : ''}`}>
        {value}
      </p>
      {note && <p className="text-xs text-text-muted">{note}</p>}
      {children}
    </div>
  )
}

/** Smaller field text for dense forms, applied to everything inside. */
export const COMPACT =
  '[&_input]:min-h-9 [&_input]:text-[13px] [&_select]:min-h-9 [&_select]:text-[13px] [&_textarea]:text-[13px] [&_label]:text-xs'

/** One setting: what it is and what it does on the left, its control on the right. */
export function SettingRow({
  title,
  note,
  children,
}: {
  title: ReactNode
  note?: ReactNode
  children?: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0">
      <div className="min-w-0">
        <p className="text-[13px] font-medium">{title}</p>
        {note && <p className="text-xs text-text-muted">{note}</p>}
      </div>
      {children && <div className="flex shrink-0 flex-wrap items-center gap-2">{children}</div>}
    </div>
  )
}
