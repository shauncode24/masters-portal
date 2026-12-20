import { RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { Button, ErrorState, Loading, Notice, controlClass, EmptyState } from '../../components/ui'
import { api, call } from '../../lib/api'
import { CURRENCIES, refreshRates, symbol, useFinanceAction, useRates, type Currency } from '../../lib/finance'
import { formatDay } from '../../lib/planner'

const SOURCE: Record<string, string> = {
  frankfurter: 'Frankfurter',
  manual: 'Typed by you',
  derived: 'Derived',
}

export function Rates() {
  const rates = useRates()
  const refresh = useFinanceAction(refreshRates)
  const [base, setBase] = useState<Currency>('USD')
  const [quote, setQuote] = useState<Currency>('INR')
  const [rate, setRate] = useState('')
  const [day, setDay] = useState('')
  const save = useFinanceAction(() =>
    call(api.PUT('/api/finance/rates', { body: { base, quote, rate, rate_date: day || null } })),
  )
  if (rates.error) return <ErrorState error={rates.error} onRetry={() => void rates.refetch()} />
  if (!rates.data) return <Loading />
  const message = refresh.data?.error ?? rates.data.error

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="max-w-xl text-compact text-text-muted">
          <p className="font-medium text-text">Central bank reference rates, updated automatically.</p>
          <p>A paid expense keeps the rate of its payment day. Rates you type are never overwritten.</p>
        </div>
        <Button type="button" variant="secondary" disabled={refresh.isPending} onClick={() => refresh.mutate(undefined)}>
          <RefreshCw aria-hidden className="mr-2 size-4" />{refresh.isPending ? 'Fetching' : 'Refresh from Frankfurter'}
        </Button>
      </div>
      {message && <Notice tone="danger">{message}</Notice>}
      {refresh.isSuccess && !message && (
        <p role="status" className="text-xs text-success">
          Rates checked just now. The latest published are from {formatDay(refresh.data.latest)}.
        </p>
      )}
      {rates.data.rates.length === 0 ? (
        <EmptyState compact>No rates stored yet. Refresh, or type one below.</EmptyState>
      ) : (
        <ul className="border-t border-border">
          {rates.data.rates.map((r) => (
            <li key={`${r.base}${r.quote}`} className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border py-3">
              <span className="text-compact">
                1 {r.base} = <span className="text-sm font-medium tabular-nums">{symbol(r.quote)}{Number(r.rate).toFixed(4).replace(/0+$/, '').replace(/\.$/, '')}</span>
              </span>
              <span className="text-xs text-text-muted">
                {formatDay(r.rate_date)} · {SOURCE[r.source] ?? r.source}
              </span>
            </li>
          ))}
        </ul>
      )}
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          save.mutate(undefined, { onSuccess: () => setRate('') })
        }}
      >
        <label className="space-y-1 text-sm text-text-muted">1 unit of
          <select value={base} onChange={(e) => setBase(e.target.value as Currency)} className={`${controlClass} block min-h-9 w-24 text-compact`}>
            {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-sm text-text-muted">equals
          <input type="number" step="any" min="0" required value={rate} onChange={(e) => setRate(e.target.value)} className={`${controlClass} block min-h-9 w-32 text-compact`} />
        </label>
        <label className="space-y-1 text-sm text-text-muted">in
          <select value={quote} onChange={(e) => setQuote(e.target.value as Currency)} className={`${controlClass} block min-h-9 w-24 text-compact`}>
            {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-sm text-text-muted">Date (blank is today)
          <input type="date" value={day} onChange={(e) => setDay(e.target.value)} className={`${controlClass} block min-h-9 w-40 text-compact`} />
        </label>
        <Button type="submit" variant="secondary" disabled={!rate || base === quote || save.isPending}>Enter a rate</Button>
      </form>
      {save.error && <Notice tone="danger">{save.error.message}</Notice>}
    </div>
  )
}
