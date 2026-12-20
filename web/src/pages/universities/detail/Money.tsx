import { ExternalLink } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Select, TextArea } from '../../../components/form'
import { headButton } from '../../../components/layout'
import { Field, Notice, UrlField } from '../../../components/ui'
import { api, call } from '../../../lib/api'
import { asInput } from '../../../lib/profile'
import {
  formatDay, formatMoney, FUNDING_KINDS, FUNDING_PERIOD, FUNDING_STATUS, useProgrammeChange, type Funding,
} from '../../../lib/planner'
import { empty, FormActions, InlineSelect, Plain, Remove, useFieldState, type Detail } from './shared'

function Cost({ p }: { p: Detail }) {
  const c = p.cost
  if (!c) return null
  const money = (v: string | null | undefined) => formatMoney(v, c.currency) ?? '—'
  const spare = c.budget !== null ? Number(c.budget) - Number(c.net) : null
  return (
    <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-16">
      <Plain
        title="Cost of the whole programme"
        intro={`The whole programme${p.duration_months ? ` (${p.duration_months} months)` : ''}, from the figures you entered. Nothing is guessed.`}
        aside={<Link to={`/universities/${p.id}/edit`} className={headButton('outline')}>Edit figures</Link>}
      >
        <ul className="divide-y divide-border border-y border-border">
          {c.lines.map((l) => (
            <li key={l.key} className="flex items-baseline justify-between gap-3 py-3 text-base">
              <span>{l.label}{l.note && <span className="ml-2 text-compact text-text-muted">{l.note}</span>}</span>
              {l.amount === null ? <span className="text-compact italic text-text-muted">Not added</span> : <span className="tabular-nums">{money(l.amount)}</span>}
            </li>
          ))}
          <li className="flex items-baseline justify-between gap-3 py-3 text-base font-semibold">
            <span>Estimated cost</span><span className="tabular-nums">{money(c.total)}</span>
          </li>
          {Number(c.funding) > 0 && (
            <li className="flex items-baseline justify-between gap-3 py-3 text-base text-success">
              <span>Awarded funding</span><span className="tabular-nums">− {money(c.funding)}</span>
            </li>
          )}
        </ul>
        {Number(c.funding) > 0 && (
          <div className="flex items-baseline justify-between gap-3">
            <span className="font-serif text-2xl">After funding</span>
            <span className="font-serif text-4xl tabular-nums">{money(c.net)}</span>
          </div>
        )}
        {c.missing.length > 0 && (
          <div className="rounded-lg bg-warning/12 p-4 text-compact">
            <p className="font-medium">Not counted yet: {c.missing.join(', ')}.</p>
            <p className="text-text-muted">The total is lower than the real cost until these are added.</p>
          </div>
        )}
        {p.fees_note && <p className="whitespace-pre-wrap text-xs text-text-muted">{p.fees_note}</p>}
        <p className="text-xs text-text-muted">Fees are set by the university and can change each semester. Check them again before you enrol.</p>
      </Plain>
      <div className="space-y-10">
        <Plain title="Budget">
          <p className="font-serif text-4xl tabular-nums">{c.budget === null ? 'Not set' : money(c.budget)}</p>
          {c.within_budget === null && c.budget !== null && <span className="inline-block rounded-full bg-warning/15 px-3 py-1 text-xs font-medium text-warning">Not complete yet</span>}
          {c.within_budget === false && <p className="text-compact text-danger">Over your budget{c.budget_gap ? ` by ${money(c.budget_gap)}` : ''}.</p>}
          {c.within_budget === true && <p className="text-compact text-success">Within your budget.</p>}
          {spare !== null && spare > 0 && c.within_budget !== false && (
            <p className="text-compact text-text-muted">{money(String(spare))} to spare so far{c.missing.length ? `, before ${c.missing.join(', ')} ${c.missing.length === 1 ? 'is' : 'are'} added` : ''}.</p>
          )}
          <Link to="/finance/budgets" className="inline-block text-compact text-accent">{c.budget === null ? 'Set a budget' : 'Change budget'}</Link>
        </Plain>
        <div className="border-t border-border pt-8">
          <Plain title={p.university.country === 'de' ? 'Blocked account' : 'Proof of funds'}>
            <p className="font-serif text-4xl tabular-nums">{c.funds_proof === null ? 'Not added' : money(c.funds_proof)}</p>
            <p className="text-compact text-text-muted">Money to show for the visa, not an extra tuition or living cost. It is not part of the total.</p>
            {p.funds_note && <p className="text-xs text-text-muted">{p.funds_note}</p>}
          </Plain>
        </div>
      </div>
    </div>
  )
}

function FundingList({ p }: { p: Detail }) {
  const [adding, setAdding] = useState(false)
  const change = useProgrammeChange(({ id, body }: { id: string; body: Partial<Funding> }) =>
    call(api.PATCH('/api/funding/{item_id}', { params: { path: { item_id: id } }, body: asInput(body) })),
  )
  const remove = useProgrammeChange((id: string) => call(api.DELETE('/api/funding/{item_id}', { params: { path: { item_id: id } } })))
  const add = useProgrammeChange((body: Record<string, string>) =>
    call(api.POST('/api/programmes/{programme_id}/funding', { params: { path: { programme_id: p.id } }, body: asInput(body) })),
  )
  const start = {
    name: '', kind: 'scholarship', amount: '', currency: p.tuition_currency, period: p.university.country === 'de' ? 'month' : 'year',
    deadline: p.scholarship_deadline ?? '', eligibility: '', url: '', status: 'considering', note: '',
  }
  const { draft, field, reset } = useFieldState(start)
  return (
    <Plain
      title="Scholarships and assistantships"
      intro="DAAD, Deutschlandstipendium, RA and TA positions and the like. Only funding marked Awarded lowers the cost."
      aside={<button type="button" onClick={() => setAdding(!adding)} className={headButton('primary')}>+ Add funding</button>}
    >
      {adding && (
        <form
          className="grid gap-3 rounded-lg border border-border-strong bg-background p-4 sm:grid-cols-2"
          onSubmit={(event: FormEvent) => {
            event.preventDefault()
            add.mutate(draft, { onSuccess: () => { reset(); setAdding(false) } })
          }}
        >
          <div className="sm:col-span-2"><Field label="Name" required placeholder="DAAD, Deutschlandstipendium, RA position" {...field('name')} /></div>
          <Select label="Kind" {...field('kind')}>{FUNDING_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}</Select>
          <Select label="Status" {...field('status')}>{FUNDING_STATUS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}</Select>
          <Field label="Amount" type="number" min={0} step="any" inputMode="decimal" {...field('amount')} />
          <div className="grid grid-cols-2 gap-3">
            <Select label="Currency" {...field('currency')}>{['USD', 'EUR', 'INR'].map((c) => <option key={c}>{c}</option>)}</Select>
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
          <FormActions busy={add.isPending} error={add.error} label="Add funding" onCancel={() => setAdding(false)} />
        </form>
      )}
      {p.funding.length ? (
        <ul className="divide-y divide-border border-y border-border">
          {p.funding.map((f) => (
            <li key={f.id} className="grid items-start gap-x-6 gap-y-2 py-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_auto]">
              <div className="min-w-0">
                <p className="text-base font-medium">
                  {f.name}
                  {f.url && (
                    <a href={f.url} target="_blank" rel="noreferrer" aria-label={`Details of ${f.name}`} className="ml-2 inline-block align-middle text-text-muted">
                      <ExternalLink aria-hidden className="size-3.5" />
                    </a>
                  )}
                </p>
                <p className="text-compact text-text-muted">
                  {FUNDING_KINDS.find((k) => k.value === f.kind)!.label}{f.eligibility ? ` · ${f.eligibility}` : ''}
                </p>
                {f.note && <p className="text-xs text-text-muted">{f.note}</p>}
              </div>
              <div className="text-compact">
                <p className="text-base">{f.amount ? `${formatMoney(f.amount, f.currency)} ${f.period === 'total' ? 'in total' : FUNDING_PERIOD[f.period]}` : 'Amount not set'}</p>
                <p className="text-text-muted">Apply by {f.deadline ? formatDay(f.deadline) : 'Not set'}</p>
                <p className={f.status === 'awarded' ? 'text-success' : 'text-text-muted'}>
                  {f.status !== 'awarded' ? 'Not counted in the cost yet' : f.amount ? 'Lowers the estimated cost' : 'Awarded; add the amount to lower the cost'}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <InlineSelect label={`Status of ${f.name}`} value={f.status} options={FUNDING_STATUS} onChange={(status) => change.mutate({ id: f.id, body: { status } })} />
                <Remove label={`Remove ${f.name}`} ask={`Remove ${f.name}?`} onConfirm={() => remove.mutate(f.id)} />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        empty('None added. Look for the university’s own scholarships and for DAAD or similar national programmes.')
      )}
      {(change.error || remove.error) && <Notice tone="danger">{(change.error ?? remove.error)!.message}</Notice>}
    </Plain>
  )
}

export function MoneyTab({ p }: { p: Detail }) {
  return (
    <div className="space-y-10">
      <Cost p={p} />
      <FundingList p={p} />
    </div>
  )
}