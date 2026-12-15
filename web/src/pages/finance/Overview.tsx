import { CircleAlert, CircleCheck, Info, RefreshCw, TriangleAlert } from 'lucide-react'
import { Link } from 'react-router'
import { Pill } from '../../components/layout'
import { ErrorState, Loading, Button } from '../../components/ui'
import { api, call } from '../../lib/api'
import { countryName } from '../../lib/countries'
import {
  categoryName, formatMoney, monthLabel, refreshRates, stageName, useFinanceAction, useSummary,
  type Currency, type Horizon, type Insight, type Summary,
} from '../../lib/finance'
import { useAccount } from '../../lib/me'
import { formatDay } from '../../lib/planner'
import { useFinanceContext } from './context'

const HORIZONS: { value: Horizon; label: string }[] = [
  { value: 'sem1', label: 'first semester' },
  { value: 'year1', label: 'first year' },
  { value: 'all', label: 'everything entered' },
]

function SectionTitle({ title, aside }: { title: string; aside?: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <h2 className="font-serif text-lg font-medium">{title}</h2>
      {aside && <span className="text-xs text-text-muted">{aside}</span>}
    </div>
  )
}

function insightText(i: Insight, currency: Currency) {
  const m = (v: string | null | undefined) => formatMoney(v, currency, true)
  switch (i.code) {
    case 'over_stage':
      return `${stageName(i.stage!)} is ${m(i.amount)} over its budget.`
    case 'over_total':
      return `You are ${m(i.amount)} over your overall budget.`
    case 'budget_used':
      return `${i.percent}% of your budget is spoken for.`
    case 'unknown':
      return `${i.count} ${i.count === 1 ? 'cost has' : 'costs have'} no amount yet, so the total is higher than shown.`
    case 'overdue':
      return `${i.count} ${i.count === 1 ? 'payment is' : 'payments are'} overdue${i.amount && Number(i.amount) ? ` (${m(i.amount)})` : ''}.`
    case 'biggest':
      return `${categoryName(i.category!)} is the biggest cost, ${i.percent}% of the total.`
    case 'rates_missing':
      return `${i.count} ${i.count === 1 ? 'amount has' : 'amounts have'} no exchange rate, so ${i.count === 1 ? 'it is' : 'they are'} left out.`
    case 'no_budget':
      return 'No budget set yet. Add one to see how far you are from it.'
    default:
      return 'Add your first expense, or start from a list of typical costs.'
  }
}

const TONE_ICON = { good: CircleCheck, warning: TriangleAlert, danger: CircleAlert, neutral: Info }
const TONE_STYLE = { good: 'text-success', warning: 'text-warning', danger: 'text-danger', neutral: 'text-text-muted' }

function Stages({ s }: { s: Summary }) {
  const max = Math.max(...s.stages.map((x) => Math.max(Number(x.estimate), Number(x.budget ?? 0))), 1)
  return (
    <section className="space-y-3">
      <SectionTitle title="By stage" aside="Budget vs. estimate" />
      <ul className="divide-y divide-border border-y border-border">
        {s.stages.map((row) => {
          const estimate = Number(row.estimate)
          const budget = row.budget === null ? null : Number(row.budget)
          const over = budget !== null && estimate > budget
          const scale = budget ?? max
          const width = (n: number) => `${Math.min(100, (n / Math.max(scale, estimate, 1)) * 100)}%`
          const tone = over ? 'bg-danger' : 'bg-success'
          return (
            <li key={row.stage}>
              <Link
                to={`/finance/expenses?stage=${row.stage}`}
                className="grid min-h-12 grid-cols-[minmax(0,7.5rem)_minmax(0,1fr)] items-center gap-x-4 gap-y-1 py-3 text-[13px] hover:bg-surface-muted sm:grid-cols-[10rem_minmax(0,1fr)_11rem]"
              >
                <span className="font-medium">{stageName(row.stage)}</span>
                <span
                  role="img"
                  aria-label={`Paid ${formatMoney(row.paid, s.currency)}, committed ${formatMoney(row.committed, s.currency)}, estimate ${formatMoney(row.estimate, s.currency)}`}
                  className="relative block h-1.5 overflow-hidden rounded-full bg-border"
                >
                  <span className={`absolute inset-y-0 left-0 opacity-30 ${tone}`} style={{ width: width(estimate) }} />
                  <span className={`absolute inset-y-0 left-0 opacity-60 ${tone}`} style={{ width: width(Number(row.committed)) }} />
                  <span className={`absolute inset-y-0 left-0 ${tone}`} style={{ width: width(Number(row.paid)) }} />
                </span>
                <span className={`col-span-2 text-right tabular-nums sm:col-span-1 ${over ? 'text-danger' : ''}`}>
                  {formatMoney(row.estimate, s.currency, true)}
                  <span className="text-text-muted"> / {budget === null ? 'no budget' : formatMoney(row.budget, s.currency, true)}</span>
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
      <p className="text-xs text-text-muted">Bar: solid is paid, medium is paid, due or planned, light is the whole estimate.</p>
    </section>
  )
}

function CashFlow({ s }: { s: Summary }) {
  if (s.months.length < 2) return null
  const max = Math.max(...s.months.map((m) => Number(m.paid) + Number(m.upcoming)), 1)
  return (
    <section className="space-y-3">
      <SectionTitle title="Month by month" aside={`Paid and still to pay, in ${s.currency}`} />
      <div className="flex h-36 items-end gap-1.5 overflow-x-auto border-b border-border pb-px" role="img"
        aria-label={`Spending by month, highest ${formatMoney(max, s.currency)}`}>
        {s.months.map((m) => {
          const total = Number(m.paid) + Number(m.upcoming)
          return (
            <div key={m.month} className="flex h-full min-w-8 flex-1 flex-col justify-end"
              title={`${monthLabel(m.month)}: ${formatMoney(m.paid, s.currency)} paid, ${formatMoney(m.upcoming, s.currency)} to pay`}>
              <span className="mb-0.5 text-center text-[10px] tabular-nums text-text-muted">{total ? formatMoney(total, s.currency, true) : ''}</span>
              <span className="block rounded-t-sm bg-accent/35" style={{ height: `${(Number(m.upcoming) / max) * 100}%` }} />
              <span className="block bg-accent" style={{ height: `${(Number(m.paid) / max) * 100}%` }} />
            </div>
          )
        })}
      </div>
      <div className="flex gap-1.5 overflow-x-auto">
        {s.months.map((m) => <span key={m.month} className="min-w-8 flex-1 text-center text-[10px] text-text-muted">{monthLabel(m.month)}</span>)}
      </div>
    </section>
  )
}

function Upcoming({ s }: { s: Summary }) {
  const { open, currency } = useFinanceContext()
  const pay = useFinanceAction((id: string) =>
    call(api.POST('/api/finance/expenses/{expense_id}/pay', { params: { path: { expense_id: id }, query: { currency } } })),
  )
  return (
    <section className="space-y-3">
      <SectionTitle title="Payments to make" aside={`${s.upcoming.length} coming`} />
      {s.upcoming.length ? (
        <ul className="divide-y divide-border border-y border-border">
          {s.upcoming.map((p) => (
            <li key={p.id} className="flex items-center gap-3 py-3">
              <button type="button" onClick={() => open(p.id)} className="min-w-0 flex-1 text-left">
                <span className="block text-[13px] font-medium">{p.title}</span>
                <span className="block text-xs text-text-muted">
                  {formatDay(p.date)}
                  {p.amount !== null && ` · ${formatMoney(p.amount, p.currency)}`}
                  {p.amount === null && ' · amount not entered'}
                </span>
              </button>
              {p.overdue ? <Pill tone="danger">Overdue</Pill> : p.status === 'due' && <Pill tone="warning">Due</Pill>}
              {p.converted && p.currency !== s.currency && (
                <span className="hidden text-[13px] tabular-nums sm:block">{formatMoney(p.converted, s.currency)}</span>
              )}
              <Button variant="secondary" className="min-h-9 px-3 text-xs" busy={pay.isPending && pay.variables === p.id} onClick={() => pay.mutate(p.id)}>
                Mark paid
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="border-t border-border pt-3 text-[13px] text-text-muted">Nothing planned or due. Set an expense to Planned or Due to see it here and in the calendar.</p>
      )}
    </section>
  )
}

function Categories({ s }: { s: Summary }) {
  const total = Number(s.total)
  if (!s.categories.length || !total) return null
  const shades = ['bg-accent', 'bg-success', 'bg-warning', 'bg-danger', 'bg-text-muted']
  const top = s.categories.slice(0, 5)
  return (
    <section className="space-y-3">
      <SectionTitle title="Where it goes" />
      <div aria-hidden className="flex h-2 overflow-hidden rounded-full bg-border">
        {top.map((c, i) => <span key={c.category} className={shades[i]} style={{ width: `${(Number(c.total) / total) * 100}%` }} />)}
      </div>
      <ul className="space-y-1.5 text-[13px]">
        {top.map((c, i) => (
          <li key={c.category} className="flex items-center gap-2">
            <span aria-hidden className={`size-2 rounded-full ${shades[i]}`} />
            <span className="flex-1">{categoryName(c.category)}</span>
            <span className="tabular-nums text-text-muted">{Math.round((Number(c.total) / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function Overview({
  horizon, onHorizon, country,
}: { horizon: Horizon; onHorizon: (h: Horizon) => void; country: 'us' | 'de' }) {
  const { currency, open } = useFinanceContext()
  const summary = useSummary(currency, horizon, country)
  const { preferences } = useAccount()
  const fees = useFinanceAction(() => call(api.POST('/api/finance/import-application-fees')))
  const starter = useFinanceAction(() => call(api.POST('/api/finance/starter', { body: { country } })))
  const rates = useFinanceAction(refreshRates)

  if (summary.error) return <ErrorState error={summary.error} onRetry={() => void summary.refetch()} />
  if (!summary.data) return <Loading />
  const s = summary.data
  const budget = s.budget === null ? null : Number(s.budget)
  const used = budget ? Math.min(100, (Number(s.total) / budget) * 100) : null

  return (
    <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_17rem] lg:gap-24">
      <div className="min-w-0 space-y-8">
        <section className="space-y-1">
          <p className="text-[13px] text-text-muted">
            Estimated to{' '}
            <select
              aria-label="Period"
              value={horizon}
              onChange={(e) => onHorizon(e.target.value as Horizon)}
              className="cursor-pointer rounded border-0 bg-transparent py-0 text-[13px] font-medium text-text underline decoration-dotted underline-offset-4"
            >
              {HORIZONS.map((h) => <option key={h.value} value={h.value}>{h.label}</option>)}
            </select>
            , {countryName(country)}
            {s.horizon !== horizon && !preferences.intake?.[country] && (
              <span> · <Link to="/profile/preferences" className="text-accent">set your intake</Link> to use this</span>
            )}
          </p>
          <p className="flex flex-wrap items-baseline gap-x-3 font-serif text-5xl tabular-nums sm:text-6xl">
            {formatMoney(s.total, currency, true)}
            {budget !== null && (
              <span className="font-sans text-[13px] text-text-muted">
                of {formatMoney(s.budget, currency, true)} budget{s.budget_from_preferences && ' (from your preferences)'}
              </span>
            )}
          </p>
          <p className="text-[13px] text-text-muted">
            {formatMoney(s.committed, currency)} paid, due or planned · rest estimated
            {s.horizon_end && ` · to ${formatDay(s.horizon_end)}`}
          </p>
          {used !== null && (
            <div aria-hidden className="mt-3 h-1.5 overflow-hidden rounded-full bg-border">
              <div className={`h-full rounded-full ${Number(s.total) > (budget ?? 0) ? 'bg-danger' : 'bg-success'}`} style={{ width: `${used}%` }} />
            </div>
          )}
        </section>

        <Stages s={s} />
        <CashFlow s={s} />
        <Upcoming s={s} />
      </div>

      <div className="min-w-0 space-y-8">
        <section className="space-y-3">
          <SectionTitle title="Unknown costs" />
          <p className="text-[13px] text-text-muted">Not counted in any total until you enter them.</p>
          {s.unknown.length ? (
            <ul className="divide-y divide-border border-y border-border">
              {s.unknown.slice(0, 8).map((u) => (
                <li key={u.key} className="flex items-start gap-3 py-3">
                  <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-medium">{u.title}</p>
                    <p className="text-xs text-text-muted">{u.detail}</p>
                  </div>
                  {u.programme_id ? (
                    <Link to={`/universities/${u.programme_id}/edit`} className="text-xs font-medium text-accent">Add</Link>
                  ) : (
                    <button type="button" onClick={() => open(u.expense_id!)} className="text-xs font-medium text-accent">Add</button>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="border-t border-border pt-3 text-[13px] text-text-muted">Every cost has an amount.</p>
          )}
          {s.unknown.length > 8 && <p className="text-xs text-text-muted">And {s.unknown.length - 8} more in Expenses.</p>}
        </section>

        <section className="space-y-3">
          <SectionTitle title="What stands out" />
          <ul className="space-y-2">
            {s.insights.map((i) => {
              const Icon = TONE_ICON[i.tone]
              return (
                <li key={i.key} className="flex items-start gap-2 text-[13px]">
                  <Icon aria-hidden className={`mt-0.5 size-4 shrink-0 ${TONE_STYLE[i.tone]}`} />
                  <span>{insightText(i, currency)}</span>
                </li>
              )
            })}
          </ul>
        </section>

        <Categories s={s} />

        <section className="space-y-3">
          <SectionTitle title="Shortcuts" />
          <div className="flex flex-col items-stretch gap-2">
            <Button variant="secondary" className="justify-start" busy={starter.isPending} onClick={() => starter.mutate(undefined)}>
              Add typical {countryName(country)} costs
            </Button>
            <Button variant="secondary" className="justify-start" busy={fees.isPending} onClick={() => fees.mutate(undefined)}>
              Import application fees
            </Button>
            <Button variant="secondary" className="justify-start" busy={rates.isPending} onClick={() => rates.mutate(undefined)}>
              <RefreshCw aria-hidden className="size-4" /> Refresh exchange rates
            </Button>
          </div>
          {(starter.data || fees.data) && (
            <p role="status" className="text-xs text-text-muted">
              {starter.data && `${starter.data.created} typical costs added without amounts. `}
              {fees.data && `${fees.data.created} application fees imported.`}
            </p>
          )}
          {s.rates_date && <p className="text-xs text-text-muted">Rates of {formatDay(s.rates_date)}{s.rates_stale && ' · refreshing'}.</p>}
        </section>
      </div>
    </div>
  )
}
