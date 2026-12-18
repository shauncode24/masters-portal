// Formulas written as on paper: a numerator over a line over a denominator.
import type { ReactNode } from 'react'

export function Fraction({ top, bottom }: { top: ReactNode; bottom: ReactNode }) {
  return (
    <span className="inline-flex flex-col items-center text-center leading-snug">
      <span className="px-2 pb-1">{top}</span>
      {/* Read aloud in place of the line. */}
      <span className="sr-only"> divided by </span>
      <span className="self-stretch border-t-2 border-current px-2 pt-1">{bottom}</span>
    </span>
  )
}

/** "name = expression" on one baseline, wrapping only between its parts on narrow screens. */
export function Equation({ name, children }: { name: ReactNode; children: ReactNode }) {
  return (
    <span className="inline-flex flex-wrap items-center justify-center gap-x-2 gap-y-2 tabular-nums">
      <span className="font-semibold">{name}</span>
      <span aria-label="equals">=</span>
      {children}
    </span>
  )
}

/** The formula that matters, set apart from the text around it. */
export function FormulaBox({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) {
  return (
    <figure className="overflow-hidden rounded-xl border-2 border-accent/40">
      <figcaption className="bg-accent/12 px-4 py-2 text-xs font-semibold tracking-wide text-accent uppercase">{title}</figcaption>
      <div className="flex justify-center overflow-x-auto px-4 py-5 text-base">{children}</div>
      {note && <div className="border-t border-border px-4 py-2 text-center text-xs text-text-muted">{note}</div>}
    </figure>
  )
}
