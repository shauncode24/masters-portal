import { useState } from 'react'
import { Button, ErrorState, Loading, controlClass } from '../../components/ui'
import { api, call } from '../../lib/api'
import {
  formatMoney, stageName, STAGES, useBudgets, useFinanceAction, useSummary, type Currency,
} from '../../lib/finance'
import { useFinanceContext } from './context'

type Scope = 'overall' | 'stage' | 'country'

function BudgetRow({
  label, scope, scopeKey, current, estimate, currency,
}: {
  label: string; scope: Scope; scopeKey: string; current: string | null; estimate: string; currency: Currency
}) {
  const [value, setValue] = useState(current ? String(Math.round(Number(current))) : '')
  const save = useFinanceAction((amount: string) =>
    call(api.PUT('/api/finance/budgets', { body: { scope, scope_key: scopeKey, amount: amount === '' ? null : amount, currency } })),
  )
  const budget = current === null ? null : Number(current)
  const est = Number(estimate)
  const over = budget !== null && est > budget
  const pct = budget ? Math.min(100, (est / budget) * 100) : 0
  const dirty = value !== (current ? String(Math.round(Number(current))) : '')
  return (
    <li className="grid items-center gap-x-4 gap-y-2 border-b border-border py-3 sm:grid-cols-[10rem_minmax(0,1fr)_12rem]">
      <span className="text-[15px] font-medium">{label}</span>
      <span className="space-y-1">
        <span aria-hidden className="block h-1.5 overflow-hidden rounded-full bg-border">
          <span className={`block h-full rounded-full ${over ? 'bg-danger' : 'bg-success'}`} style={{ width: `${pct}%` }} />
        </span>
        <span className={`block text-xs ${over ? 'text-danger' : 'text-text-muted'}`}>
          {formatMoney(estimate, currency)} estimated{budget !== null ? ` of ${formatMoney(budget, currency)}` : ' · no budget'}
        </span>
      </span>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          save.mutate(value)
        }}
      >
        <input
          type="number" min="0" inputMode="decimal" aria-label={`${label} budget in ${currency}`}
          placeholder="No budget" value={value} onChange={(e) => setValue(e.target.value)}
          className={`${controlClass} min-h-9 text-[13px]`}
        />
        <Button type="submit" variant="secondary" disabled={!dirty || save.isPending}>Save</Button>
      </form>
    </li>
  )
}

export function Budgets() {
  const { currency } = useFinanceContext()
  const budgets = useBudgets(currency)
  const summary = useSummary(currency, 'all')
  const us = useSummary(currency, 'all', 'us')
  const de = useSummary(currency, 'all', 'de')
  if (budgets.error) return <ErrorState error={budgets.error} onRetry={() => void budgets.refetch()} />
  if (summary.error) return <ErrorState error={summary.error} onRetry={() => void summary.refetch()} />
  if (!budgets.data || !summary.data || !us.data || !de.data) return <Loading />

  const find = (scope: Scope, key: string) =>
    budgets.data.budgets.find((b) => b.scope === scope && b.scope_key === key)?.converted ?? null
  const estimateOf = (scope: Scope, key: string) =>
    scope === 'overall' ? summary.data.total : key === 'us' ? us.data.total : de.data.total
  const stageEstimate = (stage: string) => summary.data.stages.find((s) => s.stage === stage)?.estimate ?? '0'

  return (
    <div className="space-y-6">
      <p className="text-[13px] text-text-muted">
        Budgets are entered in {currency}, the currency chosen above. Everything is compared with the converted estimate, which includes costs without a final amount only once you enter them.
      </p>
      <section className="space-y-2">
        <h2 className="font-serif text-lg font-medium">Overall</h2>
        <ul className="border-t border-border">
          <BudgetRow label="Total budget" scope="overall" scopeKey="" current={find('overall', '')}
            estimate={estimateOf('overall', '')} currency={currency} />
        </ul>
      </section>
      <section className="space-y-2">
        <h2 className="font-serif text-lg font-medium">By stage</h2>
        <ul className="border-t border-border">
          {STAGES.map((s) => (
            <BudgetRow key={s.value} label={stageName(s.value)} scope="stage" scopeKey={s.value}
              current={find('stage', s.value)} estimate={stageEstimate(s.value)} currency={currency} />
          ))}
        </ul>
      </section>
      <section className="space-y-2">
        <h2 className="font-serif text-lg font-medium">By country</h2>
        <ul className="border-t border-border">
          <BudgetRow label="United States" scope="country" scopeKey="us" current={find('country', 'us')}
            estimate={estimateOf('country', 'us')} currency={currency} />
          <BudgetRow label="Germany" scope="country" scopeKey="de" current={find('country', 'de')}
            estimate={estimateOf('country', 'de')} currency={currency} />
        </ul>
      </section>
    </div>
  )
}
