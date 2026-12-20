import { GraduationCap } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { Pill } from '../../components/layout'
import { buttonClass, EmptyState, ErrorState, Loading, controlClass } from '../../components/ui'
import { formatMoney, useProgrammeCosts, type ProgrammeCost } from '../../lib/finance'
import { useFinanceContext } from './context'

const COLUMNS = 'grid-cols-2 items-center gap-x-6 gap-y-2 px-4 text-compact lg:grid-cols-[minmax(0,1fr)_repeat(4,6.5rem)_9rem]'

const FIGURES: { label: string; value: 'tuition_total' | 'application_fee' | 'living' | 'linked'; missing?: ProgrammeCost['missing'] }[] = [
  { label: 'Tuition', value: 'tuition_total', missing: ['tuition', 'duration'] },
  { label: 'Fee', value: 'application_fee', missing: ['fee'] },
  { label: 'Living', value: 'living', missing: ['living'] },
  { label: 'Other logged', value: 'linked' },
]

export function Programmes() {
  const { currency } = useFinanceContext()
  const [living, setLiving] = useState('')
  const amount = Math.max(0, Number(living) || 0)
  const query = useProgrammeCosts(currency, living === '' ? null : amount)
  if (query.error) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />
  if (!query.data) return <Loading />
  const { programmes, budget } = query.data
  const max = Math.max(...programmes.map((p) => Number(p.total)), 1)

  if (!programmes.length) {
    return (
      <EmptyState icon={GraduationCap} title="No programmes to compare" action={
        <Link to="/universities/new" className={buttonClass()}>Add a programme</Link>
      }>
        Add programmes in Universities and their tuition, then the cost of each shows here.
      </EmptyState>
    )
  }
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <label className="flex items-center gap-2 text-xs text-text-muted">
          Living cost per month ({currency})
          <input type="number" min="0" inputMode="decimal" placeholder="What if…" value={living}
            onChange={(e) => setLiving(e.target.value)} className={`${controlClass} min-h-9 w-32! text-compact`} />
        </label>
        <p className="text-xs text-text-muted">Empty uses each programme's own figure. Not saved.</p>
      </div>
      <div className="overflow-hidden rounded-lg border border-border bg-surface">
        <div aria-hidden className={`${COLUMNS} hidden border-b border-border bg-surface-muted py-2 text-xs text-text-muted lg:grid`}>
          <span>Programme</span>
          {FIGURES.map((f) => <span key={f.label} className="text-right">{f.label}</span>)}
          <span className="text-right">Total</span>
        </div>
        <ul className="divide-y divide-border">
          {programmes.map((p) => {
            const total = Number(p.total)
            const pct = budget && total ? Math.round((total / Number(budget)) * 100) : null
            return (
              <li key={p.programme_id} className={`${COLUMNS} grid py-3`}>
                <Link to={`/universities/${p.programme_id}`} className="col-span-2 min-w-0 lg:col-span-1">
                  <span className="block truncate text-compact font-medium hover:underline">{p.name}</span>
                  <span className="block truncate text-xs text-text-muted">{p.university}</span>
                </Link>
                {FIGURES.map((f) => (
                  <p key={f.label} className="flex justify-between gap-2 tabular-nums lg:block lg:text-right">
                    <span className="text-text-muted lg:sr-only">{f.label}</span>
                    {f.missing?.some((m) => p.missing.includes(m)) ? (
                      <Link to={`/universities/${p.programme_id}/edit`} aria-label={`Add ${f.label.toLowerCase()} for ${p.name}`} className="text-accent">Add</Link>
                    ) : (
                      <span>{formatMoney(p[f.value], currency)}</span>
                    )}
                  </p>
                ))}
                <div className="col-span-2 space-y-1 lg:col-span-1 lg:text-right">
                  <p className="flex items-center justify-between gap-2 lg:justify-end">
                    <span className="text-text-muted lg:sr-only">Total</span>
                    {p.cheapest && <Pill tone="success">Lowest</Pill>}
                    <span className="font-serif text-base tabular-nums">{total === 0 && p.missing.length ? '—' : formatMoney(p.total, currency)}</span>
                  </p>
                  {total > 0 && (
                    <span aria-hidden className="block h-1 overflow-hidden rounded-full bg-border">
                      <span className="block h-full rounded-full bg-accent" style={{ width: `${(total / max) * 100}%` }} />
                    </span>
                  )}
                  {pct !== null && <p className="text-xs text-text-muted">{pct}% of budget</p>}
                  {p.missing.includes('rate') && <p className="text-xs text-warning">No exchange rate</p>}
                </div>
              </li>
            )
          })}
        </ul>
      </div>
      <p className="text-xs text-text-muted">Estimates; a figure not entered is left out of the total.</p>
    </div>
  )
}
