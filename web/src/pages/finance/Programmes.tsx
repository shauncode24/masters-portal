import { GraduationCap } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { Pill } from '../../components/layout'
import { EmptyState, ErrorState, Loading, controlClass } from '../../components/ui'
import { formatMoney, useProgrammeCosts, type ProgrammeCost } from '../../lib/finance'
import { useFinanceContext } from './context'

const MISSING: Record<ProgrammeCost['missing'][number], string> = {
  tuition: 'tuition not entered',
  duration: 'duration not entered',
  fee: 'application fee not entered',
  rate: 'no exchange rate',
  living: 'living cost not entered',
}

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
      <EmptyState icon={GraduationCap} title="No programmes to compare">
        Add programmes in Universities and their tuition, then the cost of each shows here.
      </EmptyState>
    )
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-1 text-sm text-text-muted">
          Living cost per month ({currency})
          <input type="number" min="0" inputMode="decimal" placeholder="Per month" value={living}
            onChange={(e) => setLiving(e.target.value)} className={`${controlClass} block min-h-9 w-48 text-[13px]`} />
        </label>
        <p className="max-w-md pb-2 text-[13px] text-text-muted">
          Left empty, each programme uses its own living cost, set with Edit on the programme. Type a figure to try a what-if; it is not saved. These are estimates; what you have logged is on the Overview.
        </p>
      </div>
      <ul className="border-t border-border">
        {programmes.map((p) => {
          const total = Number(p.total)
          const pct = budget ? Math.round((total / Number(budget)) * 100) : null
          return (
            <li key={p.programme_id} className="space-y-2 border-b border-border py-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <Link to={`/universities/${p.programme_id}`} className="min-w-0">
                  <span className="block text-[15px] font-medium hover:underline">{p.name}</span>
                  <span className="block text-[13px] text-text-muted">{p.university}</span>
                </Link>
                <span className="flex items-center gap-2">
                  {p.cheapest && <Pill tone="success">Lowest</Pill>}
                  {total === 0 && p.missing.length > 0 ? (
                    <span className="text-[13px] text-warning">Not added</span>
                  ) : (
                    <span className="font-serif text-lg tabular-nums">{formatMoney(p.total, currency)}</span>
                  )}
                </span>
              </div>
              <span aria-hidden className="block h-1.5 overflow-hidden rounded-full bg-border">
                <span className="block h-full rounded-full bg-accent" style={{ width: `${(total / max) * 100}%` }} />
              </span>
              <p className="text-xs text-text-muted">
                Tuition {formatMoney(p.tuition_total, currency)} · fee {formatMoney(p.application_fee, currency)} · logged {formatMoney(p.linked, currency)} · living {formatMoney(p.living, currency)}
                {pct !== null && ` · ${pct}% of your budget`}
              </p>
              {p.missing.length > 0 && (
                <p className="text-xs text-warning">Not counted: {p.missing.map((m) => MISSING[m]).join(', ')}.</p>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
