// Add or edit one expense, with the conversion shown as you type and receipts for saved ones.
import { X } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Select, TextArea } from '../../components/form'
import { Documents, download } from '../../components/profile/Documents'
import { ViewerContext } from '../../components/profile/viewerContext'
import { Button, Field, Notice } from '../../components/ui'
import { api, call } from '../../lib/api'
import {
  CATEGORIES, CURRENCIES, formatMoney, STAGES, STATUSES, useFinanceAction, useRates, type Category,
  type Currency, type ExpenseIn, type ExpenseOut, type ExpenseStatus, type Stage,
} from '../../lib/finance'
import { useAccount } from '../../lib/me'
import { formatDay, isoDay, useProgrammes } from '../../lib/planner'
import { asInput, useProfile } from '../../lib/profile'

export interface Defaults {
  title?: string
  category?: Category
  stage?: Stage
  country?: 'us' | 'de'
}

/** What the amount is worth in the other currencies, from the rates stored on this device's account. */
function Preview({ amount, currency }: { amount: string; currency: Currency }) {
  const rates = useRates().data
  const n = Number(amount)
  if (!rates || !n || n < 0) return null
  const lines = CURRENCIES.filter((c) => c !== currency).flatMap((quote) => {
    const rate = rates.rates.find((r) => r.base === currency && r.quote === quote)
    return rate ? [{ quote, rate }] : []
  })
  if (!lines.length) {
    return <p className="text-xs text-text-muted">No stored rate yet, so no conversion is shown.</p>
  }
  return (
    <ul className="space-y-0.5 text-xs text-text-muted" aria-label="Conversion">
      {lines.map(({ quote, rate }) => (
        <li key={quote} className="tabular-nums">
          ≈ {formatMoney(n * Number(rate.rate), quote)} at {Number(rate.rate).toPrecision(5)}
          {rate.rate_date ? ` (${formatDay(rate.rate_date)})` : ''}
        </li>
      ))}
    </ul>
  )
}

export function ExpenseSheet({
  expense,
  defaults,
  currency,
  onClose,
}: {
  expense?: ExpenseOut
  defaults?: Defaults
  currency: Currency
  onClose: () => void
}) {
  const { preferences } = useAccount()
  const programmes = useProgrammes()
  const profile = useProfile()
  const country = defaults?.country ?? expense?.country ?? preferences.country
  const [stageTouched, setStageTouched] = useState(Boolean(expense || defaults?.stage))
  const [draft, setDraft] = useState({
    title: expense?.title ?? defaults?.title ?? '',
    category: expense?.category ?? defaults?.category ?? 'application_fee',
    stage: expense?.stage ?? defaults?.stage ?? 'application',
    amount: expense?.amount ?? '',
    currency: expense?.currency ?? (country === 'de' ? 'EUR' : 'USD'),
    expense_date: expense?.expense_date ?? isoDay(new Date()),
    status: expense?.status ?? 'planned',
    recurrence: expense?.recurrence ?? 'none',
    recurrence_until: expense?.recurrence_until ?? '',
    country: expense ? (expense.country ?? '') : country,
    application_id: expense?.application_id ?? '',
    university_id: expense?.university_id ?? '',
    notes: expense?.notes ?? '',
  })
  const set = (patch: Partial<typeof draft>) => setDraft((d) => ({ ...d, ...patch }))
  const field = (key: keyof typeof draft) => ({
    value: draft[key] as string,
    onChange: (event: { target: { value: string } }) => set({ [key]: event.target.value }),
  })

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const query = { params: { query: { currency } } }
  const save = useFinanceAction((body: ExpenseIn) =>
    expense
      ? call(api.PATCH('/api/finance/expenses/{expense_id}', { params: { path: { expense_id: expense.id }, ...query.params }, body }))
      : call(api.POST('/api/finance/expenses', { ...query, body })),
  )
  const pay = useFinanceAction(() =>
    call(api.POST('/api/finance/expenses/{expense_id}/pay', { params: { path: { expense_id: expense!.id }, ...query.params } })),
  )
  const remove = useFinanceAction(() =>
    call(api.DELETE('/api/finance/expenses/{expense_id}', { params: { path: { expense_id: expense!.id } } })),
  )
  const error = save.error ?? pay.error ?? remove.error

  function chooseCategory(category: Category) {
    const suggested = CATEGORIES.find((c) => c.value === category)!.stage
    set({ category, ...(stageTouched ? {} : { stage: suggested }) })
  }

  function chooseProgramme(applicationId: string) {
    const found = programmes.data?.programmes.find((p) => p.application_id === applicationId)
    set(
      found
        ? { application_id: applicationId, university_id: found.university.id, country: found.university.country }
        : { application_id: '', university_id: '' },
    )
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    save.mutate(asInput({ ...draft }) as ExpenseIn, { onSuccess: onClose })
  }

  const slot = expense ? `receipt:${expense.id}` : null
  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-overlay sm:items-center sm:p-4">
      <form
        role="dialog"
        aria-modal="true"
        aria-label={expense ? 'Edit expense' : 'Add expense'}
        onSubmit={submit}
        className="max-h-dvh w-full max-w-xl space-y-4 overflow-y-auto rounded-t-2xl border border-border bg-surface p-5 sm:max-h-[90dvh] sm:rounded-2xl"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-lg font-medium">{expense ? 'Edit expense' : 'Add expense'}</h2>
          <button type="button" aria-label="Close" onClick={onClose} className="flex size-11 items-center justify-center">
            <X aria-hidden className="size-5" />
          </button>
        </div>

        <Field label="Title" required autoFocus placeholder="GRE General Test" {...field('title')} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Select label="Category" value={draft.category} onChange={(e) => chooseCategory(e.target.value as Category)}>
            {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </Select>
          <Select
            label="Stage"
            value={draft.stage}
            onChange={(e) => {
              setStageTouched(true)
              set({ stage: e.target.value as Stage })
            }}
          >
            {STAGES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </Select>
          <div className="space-y-1">
            <Field label="Amount" type="number" min={0} step="any" inputMode="decimal" hint="Leave empty if you do not know it yet. It is flagged, not counted." {...field('amount')} />
          </div>
          <Select label="Currency" {...field('currency')}>
            {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
          </Select>
        </div>
        <Preview amount={draft.amount} currency={draft.currency as Currency} />

        <div className="space-y-1">
          <span className="block text-sm text-text-muted">Status</span>
          <div role="radiogroup" aria-label="Status" className="flex flex-wrap gap-0.5 rounded-lg border border-border bg-surface-muted p-0.5">
            {STATUSES.map((s) => (
              <button
                key={s.value}
                type="button"
                role="radio"
                aria-checked={draft.status === s.value}
                onClick={() => set({ status: s.value as ExpenseStatus })}
                className={`min-h-9 flex-1 rounded-md px-3 text-sm ${draft.status === s.value ? 'bg-surface font-medium shadow-card' : 'text-text-muted'}`}
              >
                {s.label}
              </button>
            ))}
          </div>
          {draft.status === 'paid' && (
            <p className="text-xs text-text-muted">Paying fixes the exchange rate to the date below, so later rate changes do not move it.</p>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={draft.status === 'paid' ? 'Paid on' : 'Date'} type="date" required {...field('expense_date')} />
          <Select label="Country" {...field('country')}>
            <option value="">Not specific</option>
            <option value="us">US</option>
            <option value="de">Germany</option>
          </Select>
          <Select label="Repeats" {...field('recurrence')}>
            <option value="none">One time</option>
            <option value="monthly">Monthly</option>
            <option value="quarterly">Every 3 months</option>
            <option value="yearly">Yearly</option>
          </Select>
          {draft.recurrence !== 'none' && <Field label="Repeat until" type="date" {...field('recurrence_until')} />}
        </div>
        <Select label="Linked programme" value={draft.application_id} onChange={(e) => chooseProgramme(e.target.value)}>
          <option value="">None</option>
          {(programmes.data?.programmes ?? []).map((p) => (
            <option key={p.application_id} value={p.application_id}>{p.university.name} · {p.name}</option>
          ))}
        </Select>
        <TextArea label="Notes" {...field('notes')} />

        {slot && profile.data ? (
          <ViewerContext.Provider value={({ documentId }) => void download(documentId)}>
            <Documents profile={profile.data} slot={slot} title="Receipts" prominent />
          </ViewerContext.Provider>
        ) : (
          <p className="text-xs text-text-muted">Save the expense first, then open it to attach a receipt or take a photo.</p>
        )}

        {error && <Notice tone="danger">{error.message}</Notice>}
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" busy={save.isPending}>Save</Button>
          {expense && expense.status !== 'paid' && (
            <Button variant="secondary" busy={pay.isPending} onClick={() => pay.mutate(undefined, { onSuccess: onClose })}>
              Mark paid
            </Button>
          )}
          {expense && (
            <Button
              variant="secondary"
              className="ml-auto"
              busy={remove.isPending}
              onClick={() => window.confirm(`Delete “${expense.title}”? Its receipts stay under other files.`) && remove.mutate(undefined, { onSuccess: onClose })}
            >
              Delete
            </Button>
          )}
        </div>
      </form>
    </div>
  )
}
