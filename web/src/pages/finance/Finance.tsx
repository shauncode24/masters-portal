import { Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { NavLink, Route, Routes } from 'react-router'
import { CountryToggle } from '../../components/CountryToggle'
import { COMPACT, headButton, PageHead } from '../../components/layout'
import { CURRENCIES, useCurrency, useExpenses, useRates, type Horizon } from '../../lib/finance'
import { useAccount } from '../../lib/me'
import { useWide } from '../../lib/useWide'
import { Budgets } from './Budgets'
import { Finance as FinanceCtx, type FinanceContext } from './context'
import { ExpenseSheet, type Defaults } from './ExpenseSheet'
import { Expenses } from './Expenses'
import { Overview } from './Overview'
import { Programmes } from './Programmes'
import { Rates } from './Rates'

export function FinancePage() {
  const [currency, setCurrency] = useCurrency()
  const [horizon, setHorizon] = useState<Horizon>('sem1')
  const [target, setTarget] = useState<string | Defaults | null>(null)
  const country = useAccount().preferences.country
  const wide = useWide()
  const rates = useRates()
  const expenses = useExpenses(currency)
  const context = useMemo<FinanceContext>(() => ({ currency, open: (t) => setTarget(t ?? {}) }), [currency])
  const tab = ({ isActive }: { isActive: boolean }) =>
    `-mb-px inline-flex min-h-10 shrink-0 items-center gap-1.5 border-b-2 px-1 text-[13px] ${
      isActive ? 'border-text font-medium text-text' : 'border-transparent text-text-muted hover:text-text'
    }`
  const count = expenses.data?.expenses.length

  return (
    <FinanceCtx.Provider value={context}>
      <div className={`space-y-5 text-[13px] ${COMPACT}`}>
        <PageHead
          eyebrow="Costs, budgets and rates."
          title="Finance"
          note="Conversions use the stored rate and its date. They move, so treat them as estimates."
        >
          {!wide && <CountryToggle />}
          <div role="group" aria-label="Currency" className="inline-flex rounded-md border border-border-strong p-0.5">
            {CURRENCIES.map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={c === currency}
                onClick={() => setCurrency(c)}
                className={`min-h-8 rounded px-3 text-[13px] font-medium ${c === currency ? 'bg-surface-muted text-text shadow-sm' : 'text-text-muted hover:text-text'}`}
              >
                {c}
              </button>
            ))}
          </div>
          <button type="button" onClick={() => setTarget({})} className={headButton('dark')}>
            <Plus aria-hidden className="size-4" />Expense
          </button>
        </PageHead>

        <nav aria-label="Finance" className="-mt-2 flex gap-5 overflow-x-auto overflow-y-hidden border-b border-border [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <NavLink to="/finance" end className={tab}>Overview</NavLink>
          <NavLink to="/finance/expenses" className={tab}>
            <span className="inline-flex items-baseline gap-1.5">
              Expenses{count ? <span className="text-xs tabular-nums text-text-muted">{count}</span> : null}
            </span>
          </NavLink>
          <NavLink to="/finance/budgets" className={tab}>Budgets</NavLink>
          <NavLink to="/finance/programmes" className={tab}>Programmes</NavLink>
          <NavLink to="/finance/rates" className={tab}>Rates</NavLink>
        </nav>
        {rates.data?.error && !rates.data.rates.length && (
          <p role="status" className="text-[13px] text-warning">
            Exchange rates could not be fetched ({rates.data.error}). Amounts in other currencies are not converted until you refresh or type a rate.
          </p>
        )}

        <Routes>
          <Route index element={<Overview horizon={horizon} onHorizon={setHorizon} country={country} />} />
          <Route path="expenses" element={<Expenses />} />
          <Route path="budgets" element={<Budgets />} />
          <Route path="programmes" element={<Programmes />} />
          <Route path="rates" element={<Rates />} />
        </Routes>
      </div>
      {target !== null && (
        <ExpenseSheet
          key={typeof target === 'string' ? target : 'new'}
          expense={typeof target === 'string' ? expenses.data?.expenses.find((e) => e.id === target) : undefined}
          defaults={typeof target === 'string' ? undefined : target}
          currency={currency}
          onClose={() => setTarget(null)}
        />
      )}
    </FinanceCtx.Provider>
  )
}
