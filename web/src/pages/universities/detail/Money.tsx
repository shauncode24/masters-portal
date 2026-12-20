import { ExternalLink } from 'lucide-react'
import { type FormEvent } from 'react'
import { Link } from 'react-router'
import { Select, TextArea } from '../../../components/form'
import { Field, Notice, UrlField } from '../../../components/ui'
import { api, call } from '../../../lib/api'
import { asInput } from '../../../lib/profile'
import {
  formatDay, formatMoney, FUNDING_KINDS, FUNDING_PERIOD, FUNDING_STATUS, periodLabel, useProgrammeChange,
  type Funding,
} from '../../../lib/planner'
import { Adder, Block, empty, Facts, FormActions, InlineSelect, Remove, useFieldState, type Detail } from './shared'

function Cost({ p }: { p: Detail }) {
  const c = p.cost
  if (!c) return null
  const money = (v: string | null | undefined) => formatMoney(v, c.currency) ?? '—'
  const verdict =
    c.within_budget === null
      ? c.budget === null
        ? 'No budget set'
        : 'Not complete yet'
      : c.within_budget
        ? 'Within your budget'
        : 'Over your budget'
  return (
    <Block
      title="What it adds up to"
      intro={`The whole programme${p.duration_months ? ` (${p.duration_months} months)` : ''}, from the figures you entered. Nothing is guessed.`}
      aside={<Link to={`/universities/${p.id}/edit`} className="text-accent">Edit figures</Link>}
    >
      <ul className="divide-y divide-border border-y border-border">
        {c.lines.map((l) => (
          <li key={l.key} className="flex items-baseline justify-between gap-3 py-2 text-compact">
            <span>
              {l.label}
              {l.note && <span className="block text-xs text-text-muted">{l.note}</span>}
            </span>
            {l.amount === null ? <span className="text-warning">Not added</span> : <span className="tabular-nums">{money(l.amount)}</span>}
          </li>
        ))}
        <li className="flex items-baseline justify-between gap-3 py-2 text-sm font-medium">
          <span>Estimated cost</span>
          <span className="tabular-nums">{money(c.total)}</span>
        </li>
        {Number(c.funding) > 0 && (
          <li className="flex items-baseline justify-between gap-3 py-2 text-compact">
            <span>Awarded funding<span className="block text-xs text-text-muted">Only what is marked Awarded below</span></span>
            <span className="tabular-nums text-success">− {money(c.funding)}</span>
          </li>
        )}
        {Number(c.funding) > 0 && (
          <li className="-mx-2 flex items-baseline justify-between gap-3 rounded-lg bg-surface-muted px-2 py-3 text-base font-semibold">
            <span>After funding</span>
            <span className="tabular-nums">{money(c.net)}</span>
          </li>
        )}
      </ul>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg bg-surface-muted p-3 text-compact">
          <p className="text-xs text-text-muted">Your budget, against the estimated cost</p>
          <p className="text-base font-medium tabular-nums">{c.budget === null ? 'Not set' : money(c.budget)}</p>
          <p className={c.within_budget === false ? 'text-danger' : c.within_budget ? 'text-success' : 'text-text-muted'}>
            {verdict}
            {c.within_budget === false && c.budget_gap && ` by ${money(c.budget_gap)}`}
            {c.within_budget && c.budget_gap && ` · ${money(String(-Number(c.budget_gap)))} to spare`}
          </p>
          {c.budget === null && <Link to="/finance/budgets" className="text-xs text-accent">Set a budget →</Link>}
        </div>
        <div className="rounded-lg bg-surface-muted p-3 text-compact">
          <p className="text-xs text-text-muted">{p.university.country === 'de' ? 'Visa blocked-account requirement' : 'Visa proof of funds'}</p>
          <p className="text-base font-medium tabular-nums">{c.funds_proof === null ? 'Not added' : money(c.funds_proof)}</p>
          <p className="text-xs text-text-muted">Money to show for the visa, not an extra tuition or living cost. It is not part of the total above.</p>
          {p.funds_note && <p className="text-xs text-text-muted">{p.funds_note}</p>}
        </div>
      </div>
      {c.missing.length > 0 && (
        <p className="text-xs text-warning">Not counted yet: {c.missing.join(', ')}. The total is lower than the real cost until these are added.</p>
      )}
      {p.fees_note && <p className="whitespace-pre-wrap text-xs text-text-muted">{p.fees_note}</p>}
    </Block>
  )
}

function FundingList({ p }: { p: Detail }) {
  const change = useProgrammeChange(({ id, body }: { id: string; body: Partial<Funding> }) =>
    call(api.PATCH('/api/funding/{item_id}', { params: { path: { item_id: id } }, body: asInput(body) })),
  )
  const remove = useProgrammeChange((id: string) =>
    call(api.DELETE('/api/funding/{item_id}', { params: { path: { item_id: id } } })),
  )
  const add = useProgrammeChange((body: Record<string, string>) =>
    call(api.POST('/api/programmes/{programme_id}/funding', { params: { path: { programme_id: p.id } }, body: asInput(body) })),
  )
  const start = {
    name: '', kind: 'scholarship', amount: '', currency: p.tuition_currency, period: p.university.country === 'de' ? 'month' : 'year',
    deadline: p.scholarship_deadline ?? '', eligibility: '', url: '', status: 'considering', note: '',
  }
  const { draft, field, reset } = useFieldState(start)
  return (
    <Block
      title="Scholarships and assistantships"
      intro="DAAD, Deutschlandstipendium, RA and TA positions and the like. Only funding marked Awarded lowers the cost above."
    >
      {p.funding.length ? (
        <ul className="divide-y divide-border border-y border-border">
          {p.funding.map((f) => (
            <li key={f.id} className="space-y-1 py-3">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <div className="min-w-0 flex-1">
                  <p className="text-compact font-medium">{f.name}</p>
                  <p className="text-xs text-text-muted">
                    {FUNDING_KINDS.find((k) => k.value === f.kind)!.label}
                    {f.amount && ` · ${formatMoney(f.amount, f.currency)} ${FUNDING_PERIOD[f.period]}`}
                    {f.deadline && ` · apply by ${formatDay(f.deadline)}`}
                  </p>
                </div>
                <InlineSelect
                  label={`Status of ${f.name}`} value={f.status} options={FUNDING_STATUS}
                  onChange={(status) => change.mutate({ id: f.id, body: { status } })}
                />
                <Remove label={`Remove ${f.name}`} ask={`Remove ${f.name}?`} onConfirm={() => remove.mutate(f.id)} />
              </div>
              <p className={`text-xs ${f.status === 'awarded' ? 'text-success' : 'text-text-muted'}`}>
                {f.status !== 'awarded'
                  ? 'Not counted in the cost yet'
                  : f.amount ? 'Lowers the estimated cost above' : 'Awarded; add the amount to lower the cost'}
              </p>
              {f.eligibility && <p className="text-xs text-text-muted">Eligibility: {f.eligibility}</p>}
              {f.note && <p className="text-xs text-text-muted">{f.note}</p>}
              {f.url && (
                <a href={f.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-accent">
                  Details <ExternalLink aria-hidden className="size-3" />
                </a>
              )}
            </li>
          ))}
        </ul>
      ) : (
        empty('None added. Look for the university’s own scholarships and for DAAD or similar national programmes.')
      )}
      {(change.error || remove.error) && <Notice tone="danger">{(change.error ?? remove.error)!.message}</Notice>}
      <Adder label="Add funding">
        {(close) => (
          <form
            className="grid gap-3 sm:grid-cols-2"
            onSubmit={(event: FormEvent) => {
              event.preventDefault()
              add.mutate(draft, { onSuccess: () => { reset(); close() } })
            }}
          >
            <div className="sm:col-span-2"><Field label="Name" required placeholder="DAAD, Deutschlandstipendium, RA position" {...field('name')} /></div>
            <Select label="Kind" {...field('kind')}>
              {FUNDING_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
            </Select>
            <Select label="Status" {...field('status')}>
              {FUNDING_STATUS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
            </Select>
            <Field label="Amount" type="number" min={0} step="any" inputMode="decimal" {...field('amount')} />
            <div className="grid grid-cols-2 gap-3">
              <Select label="Currency" {...field('currency')}>
                {['USD', 'EUR', 'INR'].map((c) => <option key={c}>{c}</option>)}
              </Select>
              <Select label="Paid" {...field('period')}>
                <option value="month">Per month</option>
                <option value="semester">Per semester</option>
                <option value="year">Per year</option>
                <option value="total">In total</option>
              </Select>
            </div>
            <Field label="Apply by" type="date" {...field('deadline')} />
            <UrlField label="Link" {...field('url')} />
            <div className="sm:col-span-2"><TextArea label="Who can get it" {...field('eligibility')} /></div>
            <div className="sm:col-span-2"><Field label="Note" {...field('note')} /></div>
            <FormActions busy={add.isPending} error={add.error} label="Add funding" onCancel={close} />
          </form>
        )}
      </Adder>
    </Block>
  )
}

/** The rates behind the total, kept out of the way: only the application fee's state is new here. */
function Charges({ p }: { p: Detail }) {
  const money = (v: string | null) => formatMoney(v, p.tuition_currency)
  const fee = p.fee_status === 'waived' ? 'Waived' : p.fee_amount ? `${formatMoney(p.fee_amount, p.fee_currency)} · ${p.fee_status === 'paid' ? 'paid' : 'not paid'}` : null
  return (
    <details className="rounded-2xl border border-border bg-surface p-4 sm:px-6">
      <summary className="flex min-h-9 cursor-pointer flex-wrap items-center justify-between gap-2 text-compact">
        <span className="font-medium">Rates and application fee</span>
        <span className="text-text-muted">Application fee: {fee ?? 'not added'}</span>
      </summary>
      <div className="pt-2">
        <Facts
          rows={[
            ['Tuition', p.tuition_amount !== null ? (Number(p.tuition_amount) === 0 ? 'None' : `${money(p.tuition_amount)} ${periodLabel(p.tuition_period)}`) : null],
            [p.university.country === 'de' ? 'Semester contribution' : 'Mandatory fees', p.semester_contribution ? `${money(p.semester_contribution)} / sem` : null],
            ['Living costs', p.living_cost_monthly ? `${money(p.living_cost_monthly)} / month` : null],
          ]}
        />
      </div>
    </details>
  )
}

export function MoneyTab({ p }: { p: Detail }) {
  return (
    <div className="space-y-6">
      <Cost p={p} />
      <FundingList p={p} />
      <Charges p={p} />
    </div>
  )
}

