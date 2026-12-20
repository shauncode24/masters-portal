import { CircleAlert, CircleCheck, Info, RefreshCw, TriangleAlert } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { Panel, Pill, Tile } from '../../components/layout'
import { ErrorState, Loading, Button, EmptyState } from '../../components/ui'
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
    <Panel title="Spend vs budget" note="Each stage of the journey: what it is expected to cost against its budget." aside="Budget vs. estimate">
      <ul className="divide-y divide-border">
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
                className="grid min-h-12 grid-cols-[minmax(0,7.5rem)_minmax(0,1fr)] items-center gap-x-4 gap-y-1 py-3 text-xs hover:bg-surface-muted sm:grid-cols-[10rem_minmax(0,1fr)_11rem]"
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
    </Panel>
  )
}

function CashFlow({ s }: { s: Summary }) {
  const [picked, setPicked] = useState<string | null>(null)
  const chart = useRef<HTMLDivElement>(null)
  const sizes = s.months.map((m) => Number(m.paid) + Number(m.upcoming))
  const largest = sizes.indexOf(Math.max(...sizes, 0))
  // On a narrow screen the largest month can start out of sight.
  useEffect(() => {
    const box = chart.current
    const bar = box?.querySelectorAll('button')[largest]
    if (box && bar) box.scrollLeft = bar.offsetLeft - box.offsetLeft - (box.clientWidth - bar.offsetWidth) / 2
  }, [largest, s.months.length])
  if (s.months.length < 2) return null
  const max = Math.max(...s.months.map((m) => Number(m.paid) + Number(m.upcoming)), 1)
  const words = (m: Summary['months'][number]) =>
    `${monthLabel(m.month)}: ${formatMoney(m.paid, s.currency)} paid, ${formatMoney(m.upcoming, s.currency)} to pay`
  const chosen = s.months.find((m) => m.month === picked)
  // A month with a cost always shows, however small beside the largest.
  const bar = (value: string) => ({ height: `${(Number(value) / max) * 100}%`, minHeight: Number(value) ? 3 : 0 })
  return (
    <Panel title="Month by month" note="What has been paid and is still to pay in each month. Costs with no amount are not included." aside={s.currency}>
      <div ref={chart} className="overflow-x-auto">
        <div className="flex h-36 items-end gap-2 border-b border-border pb-px">
          {s.months.map((m) => {
            const total = Number(m.paid) + Number(m.upcoming)
            return (
              <button
                key={m.month}
                type="button"
                aria-label={words(m)}
                aria-pressed={m.month === picked}
                onClick={() => setPicked(m.month)}
                onFocus={() => setPicked(m.month)}
                onMouseEnter={() => setPicked(m.month)}
                className={`flex h-full min-w-12 flex-1 flex-col justify-end ${m.month === picked ? 'bg-surface-muted' : ''}`}
              >
                <span className="mb-0.5 text-center text-xs tabular-nums text-text-muted">{total ? formatMoney(total, s.currency, true) : '0'}</span>
                <span className="block w-full rounded-t-sm bg-accent/35" style={bar(m.upcoming)} />
                <span className="block w-full bg-accent" style={bar(m.paid)} />
              </button>
            )
          })}
        </div>
        <div aria-hidden className="flex gap-2">
          {s.months.map((m) => <span key={m.month} className="min-w-12 flex-1 text-center text-xs text-text-muted">{monthLabel(m.month)}</span>)}
        </div>
      </div>
      <p aria-live="polite" className="text-xs tabular-nums">{chosen ? words(chosen) : `Largest: ${words(s.months[largest]!)}. Select another month for its figures.`}</p>
      <p className="flex gap-4 text-xs text-text-muted">
        <span className="inline-flex items-center gap-2"><span aria-hidden className="size-2 rounded-sm bg-accent" />Paid</span>
        <span className="inline-flex items-center gap-2"><span aria-hidden className="size-2 rounded-sm bg-accent/35" />Still to pay</span>
      </p>
      <table className="sr-only">
        <caption>Month by month, in {s.currency}</caption>
        <thead><tr><th>Month</th><th>Paid</th><th>Still to pay</th></tr></thead>
        <tbody>
          {s.months.map((m) => (
            <tr key={m.month}><th>{monthLabel(m.month)}</th><td>{formatMoney(m.paid, s.currency)}</td><td>{formatMoney(m.upcoming, s.currency)}</td></tr>
          ))}
        </tbody>
      </table>
    </Panel>
  )
}

function Upcoming({ s }: { s: Summary }) {
  const { open, currency } = useFinanceContext()
  const pay = useFinanceAction((id: string) =>
    call(api.POST('/api/finance/expenses/{expense_id}/pay', { params: { path: { expense_id: id }, query: { currency } } })),
  )
  return (
    <Panel title="Payments to make" note="Planned or due expenses, nearest first." aside={`${s.upcoming.length} coming`}>
      {s.upcoming.length ? (
        <ul className="divide-y divide-border">
          {s.upcoming.map((p) => (
            <li key={p.id} className="flex items-center gap-3 py-3">
              <button type="button" onClick={() => open(p.id)} className="min-w-0 flex-1 text-left">
                <span className="block text-compact font-medium">{p.title}</span>
                <span className="block text-xs text-text-muted">
                  {formatDay(p.date)}
                  {p.amount !== null && ` · ${formatMoney(p.amount, p.currency)}`}
                  {p.amount === null && ' · amount not entered'}
                </span>
              </button>
              {p.overdue ? <Pill tone="danger">Overdue</Pill> : p.status === 'due' && <Pill tone="warning">Due</Pill>}
              {p.converted && p.currency !== s.currency && (
                <span className="hidden text-compact tabular-nums sm:block">{formatMoney(p.converted, s.currency)}</span>
              )}
              <Button variant="secondary" size="sm" busy={pay.isPending && pay.variables === p.id} onClick={() => pay.mutate(p.id)}>
                Mark paid
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState compact action={<Link to="/finance/expenses" className="inline-flex min-h-11 items-center text-sm font-medium text-accent">Open expenses</Link>}>Nothing planned or due. Planned and due expenses show here and in the calendar.</EmptyState>
      )}
    </Panel>
  )
}

function Categories({ s }: { s: Summary }) {
  const total = Number(s.total)
  if (!s.categories.length || !total) return null
  const shades = ['bg-chart-1', 'bg-chart-2', 'bg-chart-3', 'bg-chart-4', 'bg-chart-5']
  const share = (amount: string) => {
    const percent = (Number(amount) / total) * 100
    return percent > 0 && percent < 1 ? '<1%' : `${Math.round(percent)}%`
  }
  const top = s.categories.slice(0, 5)
  return (
    <Panel title="Where it goes" note="Share of the total by category.">
      <div aria-hidden className="flex h-2 overflow-hidden rounded-full bg-border">
        {top.map((c, i) => <span key={c.category} className={shades[i]} style={{ width: `${(Number(c.total) / total) * 100}%` }} />)}
      </div>
      <ul className="space-y-2 text-compact">
        {top.map((c, i) => (
          <li key={c.category} className="flex items-center gap-2">
            <span aria-hidden className={`size-2 rounded-full ${shades[i]}`} />
            <span className="flex-1">{categoryName(c.category)}</span>
            <span className="tabular-nums text-text-muted">{share(c.total)}</span>
          </li>
        ))}
      </ul>
    </Panel>
  )
}

export function Overview({
  horizon, onHorizon, country,
}: { horizon: Horizon; onHorizon: (h: Horizon) => void; country: 'us' | 'de' }) {
  const { currency, open } = useFinanceContext()
  const summary = useSummary(currency, horizon)
  const { preferences } = useAccount()
  const starter = useFinanceAction(() => call(api.POST('/api/finance/starter', { body: { country } })))
  const rates = useFinanceAction(refreshRates)

  if (summary.error) return <ErrorState error={summary.error} onRetry={() => void summary.refetch()} />
  if (!summary.data) return <Loading />
  const s = summary.data
  const budget = s.budget === null ? null : Number(s.budget)
  const used = budget ? Math.min(100, (Number(s.total) / budget) * 100) : null

  const left = budget === null ? null : budget - Number(s.total)
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_19rem]">
      <div className="min-w-0 space-y-5">
        <Panel
          title="Estimated cost"
          note={
            <>
              {countryName(country)}{s.horizon_end && ` · to ${formatDay(s.horizon_end)}`}. Conversions are estimates.
              {s.horizon !== horizon && !preferences.intake?.[country] && (
                <span> <Link to="/profile/preferences" className="text-accent">Set your intake</Link> to use this period.</span>
              )}
            </>
          }
          aside={
            <select
              aria-label="Period"
              value={horizon}
              onChange={(e) => onHorizon(e.target.value as Horizon)}
              className="cursor-pointer rounded-lg border border-border-strong bg-surface px-2 text-xs font-medium text-text"
            >
              {HORIZONS.map((h) => <option key={h.value} value={h.value}>To {h.label}</option>)}
            </select>
          }
        >
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <Tile label="Paid" value={formatMoney(s.paid, currency, true)} />
            <Tile label="Committed" value={formatMoney(s.committed, currency, true)} note="Paid, due or planned" />
            <Tile label="Estimated" value={formatMoney(s.total, currency, true)} note="Everything listed">
              {used !== null && (
                <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-border">
                  <div className={`h-full rounded-full ${Number(s.total) > (budget ?? 0) ? 'bg-danger' : 'bg-success'}`} style={{ width: `${used}%` }} />
                </div>
              )}
            </Tile>
            <Tile
              label="Budget"
              value={budget === null ? 'Not set' : formatMoney(s.budget, currency, true)}
              note={budget === null ? <Link to="/finance/budgets" className="text-accent">Set a budget</Link> : 'One budget, for either country'}
            />
            <Tile
              label={left !== null && left < 0 ? 'Over budget' : 'Left in budget'}
              value={left === null ? '—' : formatMoney(String(Math.abs(left)), currency, true)}
              tone={left === null ? undefined : left < 0 ? 'danger' : 'success'}
              note={left === null ? 'Needs a budget' : `${Math.round(used ?? 0)}% used by ${HORIZONS.find((h) => h.value === horizon)?.label}`}
            />
          </div>
        </Panel>

        <CashFlow s={s} />
        <Stages s={s} />
        <Upcoming s={s} />
      </div>

      <div className="min-w-0 space-y-5">
        <Panel title="What stands out">
          <ul className="space-y-2">
            {s.insights.map((i) => {
              const Icon = TONE_ICON[i.tone]
              return (
                <li key={i.key} className="flex items-start gap-2 text-xs">
                  <Icon aria-hidden className={`mt-0.5 size-4 shrink-0 ${TONE_STYLE[i.tone]}`} />
                  <span>{insightText(i, currency)}</span>
                </li>
              )
            })}
          </ul>
        </Panel>

        <Panel title="Unknown costs" note="Not counted in any total until you enter them.">
          {s.unknown.length ? (
            <ul className="divide-y divide-border">
              {s.unknown.slice(0, 8).map((u) => (
                <li key={u.key} className="flex items-start gap-3 py-3">
                  <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
                  <div className="min-w-0 flex-1">
                    <p className="text-compact font-medium">{u.title}</p>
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
            <p className="rounded-lg bg-surface-muted p-3 text-xs text-text-muted">Every cost has an amount.</p>
          )}
          {s.unknown.length > 8 && <p className="text-xs text-text-muted">And {s.unknown.length - 8} more in Expenses.</p>}
        </Panel>

        <Categories s={s} />

        <Panel title="Shortcuts" note={s.rates_date ? `Rates of ${formatDay(s.rates_date)}${s.rates_stale ? ' · refreshing' : ''}.` : undefined}>
          <div className="flex flex-col items-stretch gap-2">
            <Button variant="secondary" size="sm" className="justify-start" busy={starter.isPending} onClick={() => starter.mutate(undefined)}>
              Add typical {countryName(country)} costs
            </Button>
            <Button variant="secondary" size="sm" className="justify-start" busy={rates.isPending} onClick={() => rates.mutate(undefined)}>
              <RefreshCw aria-hidden className="size-4" /> Refresh exchange rates
            </Button>
          </div>
          {starter.data && (
            <p role="status" className="text-xs text-text-muted">
              {starter.data.created} typical costs added without amounts.
            </p>
          )}
          <p className="text-xs text-text-muted">
            Application fees follow each programme's fee automatically; edit either side and the other updates.
          </p>
        </Panel>
      </div>
    </div>
  )
}
