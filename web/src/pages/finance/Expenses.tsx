import { Camera, Download, Paperclip, Receipt } from 'lucide-react'
import { useMemo } from 'react'
import { useSearchParams } from 'react-router'
import { Pill } from '../../components/layout'
import { controlClass, EmptyState, ErrorState, Loading } from '../../components/ui'
import { api } from '../../lib/api'
import { saveFile } from '../../lib/files'
import {
  categoryName, formatMoney, stageName, STAGES, STATUSES, useExpenses, type ExpenseOut, type ExpenseStatus,
} from '../../lib/finance'
import { formatDay } from '../../lib/planner'
import { useProfile } from '../../lib/profile'
import { useFinanceContext } from './context'

const GRID = 'lg:grid lg:grid-cols-[minmax(0,1fr)_7.5rem_7rem_6.5rem_7rem_10rem_1.5rem] lg:items-center lg:gap-x-4'
const TONE: Record<ExpenseStatus, 'success' | 'danger' | 'accent' | 'neutral'> = {
  paid: 'success', due: 'danger', planned: 'accent', estimated: 'neutral',
}
const dayShort = (d: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(new Date(`${d}T00:00:00`))

function Converted({ e, currency }: { e: ExpenseOut; currency: string }) {
  const c = e.converted
  if (e.amount === null) return <span className="text-text-muted">—</span>
  if (e.currency === currency) return <span className="block text-right tabular-nums">{formatMoney(e.amount, e.currency)}</span>
  if (c.amount === null) return <span className="text-compact text-warning">No rate stored</span>
  return (
    <span className="block text-right">
      <span className="block tabular-nums">{formatMoney(c.amount, currency as never)}</span>
      {c.rate_date && (
        <span className="block text-xs text-text-muted">
          {c.locked ? 'fixed ' : ''}@ rate of {dayShort(c.rate_date)}{c.source === 'manual' ? ' (typed)' : ''}
        </span>
      )}
    </span>
  )
}

export function Expenses() {
  const { currency, open } = useFinanceContext()
  const query = useExpenses(currency)
  const profile = useProfile()
  const [params, setParams] = useSearchParams()
  const stage = params.get('stage') ?? ''
  const status = params.get('status') ?? ''
  const q = params.get('q') ?? ''
  const missing = params.get('missing') === '1'
  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  const receipts = useMemo(() => {
    const ids = new Set<string>()
    for (const d of profile.data?.documents ?? []) {
      if (d.slot.startsWith('receipt:') && !d.superseded) ids.add(d.slot.slice(8))
    }
    return ids
  }, [profile.data])

  if (query.error) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />
  if (!query.data) return <Loading />

  const all = query.data.expenses
  const rows = all.filter(
    (e) =>
      (!stage || e.stage === stage) &&
      (!status || e.status === status) &&
      (!missing || e.amount === null) &&
      (!q || [e.title, e.university, e.notes].some((v) => v?.toLowerCase().includes(q.toLowerCase()))),
  )
  const total = rows.reduce((sum, e) => sum + Number(e.converted.amount ?? 0), 0)

  if (!all.length) {
    return (
      <EmptyState icon={Receipt} title="No expenses yet" action={
        <button type="button" onClick={() => open()} className="inline-flex min-h-11 items-center rounded-lg bg-accent px-4 text-sm font-medium text-on-accent">Add an expense</button>
      }>
        Add what you pay or expect to pay. Amounts you do not know yet can stay empty; they are flagged, not guessed.
      </EmptyState>
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <input type="search" aria-label="Search expenses" placeholder="Search" value={q} onChange={(e) => set('q', e.target.value)} className={`${controlClass} min-h-9 w-44! text-compact`} />
        <select aria-label="Stage" value={stage} onChange={(e) => set('stage', e.target.value)} className={`${controlClass} min-h-9 w-auto! text-compact`}>
          <option value="">All stages</option>
          {STAGES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
        <select aria-label="Status" value={status} onChange={(e) => set('status', e.target.value)} className={`${controlClass} min-h-9 w-auto! text-compact`}>
          <option value="">Any status</option>
          {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
        <label className="inline-flex min-h-9 items-center gap-2 text-compact">
          <input type="checkbox" className="size-4 accent-accent" checked={missing} onChange={(e) => set('missing', e.target.checked ? '1' : '')} />
          No amount yet
        </label>
        <button
          type="button"
          className="ml-auto inline-flex min-h-9 items-center gap-2 rounded-lg border border-border-strong bg-surface px-3 text-compact font-medium"
          onClick={() =>
            void saveFile(
              api.GET('/api/finance/expenses.csv', { params: { query: { currency } }, parseAs: 'blob' }),
              'expenses.csv',
            ).catch((error: Error) => window.alert(error.message))
          }
        >
          <Download aria-hidden className="size-4" /> CSV
        </button>
      </div>
      {query.data.unconverted > 0 && (
        <p role="status" className="text-compact text-warning">
          {query.data.unconverted} {query.data.unconverted === 1 ? 'amount has' : 'amounts have'} no stored exchange rate, so it is not converted. Open Rates to fetch or type one.
        </p>
      )}

      <div>
        <div className={`hidden border-b border-border pb-2 text-xs text-text-muted ${GRID}`}>
          <span>Expense</span><span>Stage</span><span>Date</span><span>Status</span>
          <span className="text-right">Amount</span><span className="text-right">In {currency}</span><span />
        </div>
        {rows.length ? (
          <ul>
            {rows.map((e) => (
              <li key={e.id} className={`border-b border-border py-3 max-lg:grid max-lg:grid-cols-[minmax(0,1fr)_auto] max-lg:gap-x-3 max-lg:gap-y-1 ${GRID}`}>
                <button type="button" onClick={() => open(e.id)} className="min-w-0 text-left max-lg:col-start-1 max-lg:row-start-1">
                  <span className="block text-base font-medium hover:underline">{e.title}</span>
                  <span className="block text-compact text-text-muted">
                    {[e.university ?? (e.country ? (e.country === 'us' ? 'All US' : 'All Germany') : categoryName(e.category)),
                      e.recurrence !== 'none' ? `repeats ${e.recurrence}` : null].filter(Boolean).join(' · ')}
                  </span>
                </button>
                <span className="text-sm max-lg:hidden">{stageName(e.stage)}</span>
                <span className="text-sm tabular-nums text-text-muted max-lg:col-start-1 max-lg:row-start-2 max-lg:text-xs">
                  <span className="lg:hidden">{stageName(e.stage)} · </span>{formatDay(e.expense_date)}
                </span>
                <span className="max-lg:col-start-1 max-lg:row-start-3"><Pill tone={TONE[e.status]}>{STATUSES.find((s) => s.value === e.status)!.label}</Pill></span>
                <span className="text-right text-sm tabular-nums max-lg:col-start-2 max-lg:row-start-1">{e.amount === null ? <span className="text-compact text-warning">Not entered</span> : formatMoney(e.amount, e.currency)}</span>
                <span className="text-sm max-lg:col-start-2 max-lg:row-start-2 max-lg:row-span-2"><Converted e={e} currency={currency} /></span>
                <span className="justify-self-end max-lg:col-start-2 max-lg:row-start-3 max-lg:self-end">
                  {receipts.has(e.id) ? (
                    <Paperclip aria-label="Has a receipt" className="size-4 text-text-muted" />
                  ) : e.status === 'paid' ? (
                    <button type="button" title="Add a receipt" aria-label={`Add a receipt for ${e.title}`} className="inline-flex min-h-8 items-center gap-1 text-xs text-warning" onClick={() => open(e.id)}>
                      <Camera aria-hidden className="size-4" />
                      <span className="lg:sr-only">Receipt</span>
                    </button>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="border-b border-border py-6 text-compact text-text-muted">Nothing matches these filters.</p>
        )}
      </div>
      <p className="flex flex-wrap justify-between gap-2 text-compact text-text-muted">
        <span>{rows.length} of {all.length} expenses · repeats counted once here</span>
        <span className="tabular-nums">Listed total {formatMoney(total, currency)}</span>
      </p>
    </div>
  )
}
