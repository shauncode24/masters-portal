// Visa, pre-departure and arrival steps for the country the toggle is on. The app ticks what it
// can see (an accepted offer, a paid deposit); the rest is yours. Each step links to the official page.
import { ExternalLink, IdCard } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { headButton, PageHeader } from '../components/layout'
import { TextArea } from '../components/form'
import { Documents, download } from '../components/profile/Documents'
import { ViewerContext } from '../components/profile/viewerContext'
import { Button, EmptyState, ErrorState, Field, Loading, Notice } from '../components/ui'
import { api, call } from '../lib/api'
import { countryName } from '../lib/countries'
import { formatDay, useAction, useVisa, type VisaItem } from '../lib/planner'
import { asInput, useProfile } from '../lib/profile'

const PHASES = [
  { value: 'before', label: 'Before you apply for the visa' },
  { value: 'visa', label: 'The visa' },
  { value: 'arrival', label: 'After you arrive' },
] as const

const STATUS = [
  { value: 'todo', label: 'To do' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'done', label: 'Done' },
  { value: 'not_needed', label: 'Not needed' },
] as const

/** The date, a note and the proof for one step, opened from its row. */
function Detail({ item, save }: { item: VisaItem; save: (body: Record<string, unknown>, done: () => void) => void }) {
  const profile = useProfile()
  const [due, setDue] = useState(item.due_date ?? '')
  const [notes, setNotes] = useState(item.notes ?? '')
  const dirty = due !== (item.due_date ?? '') || notes !== (item.notes ?? '')
  return (
    <form
      data-dirty={dirty}
      className="w-full space-y-3 rounded-xl border border-border bg-surface p-3"
      onSubmit={(event) => {
        event.preventDefault()
        save({ due_date: due || null, notes: notes || null }, () => {})
      }}
    >
      <Field label="Date" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
      <TextArea label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
      <Button type="submit" disabled={!dirty}>Save</Button>
      {profile.data && (
        <ViewerContext.Provider value={({ documentId }) => void download(documentId)}>
          <Documents profile={profile.data} slot={`visa:${item.id}`} title="Attachments" />
        </ViewerContext.Provider>
      )}
    </form>
  )
}

function Row({ item }: { item: VisaItem }) {
  const [open, setOpen] = useState(false)
  const change = useAction((body: Record<string, unknown>) =>
    call(api.PATCH('/api/visa/{item_id}', { params: { path: { item_id: item.id } }, body: asInput(body) })),
  )
  const remove = useAction(() => call(api.DELETE('/api/visa/{item_id}', { params: { path: { item_id: item.id } } })))
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3">
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className={`text-[13px] font-medium ${item.status === 'done' || item.status === 'not_needed' ? 'text-text-muted line-through' : ''}`}>{item.title}</p>
        <p className="text-xs text-text-muted">
          {item.due_date ? `Around ${formatDay(item.due_date)}` : 'No fixed date'}
          {item.status_source === 'auto' && item.reason && ` · ${item.reason}`}
        </p>
        {item.source_url && (
          <a href={item.source_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-accent">
            Official page <ExternalLink aria-hidden className="size-3" />
          </a>
        )}
      </div>
      <button type="button" aria-expanded={open} aria-label={`Details of ${item.title}`} onClick={() => setOpen(!open)} className="min-h-9 text-xs font-medium text-accent">
        {open ? 'Close' : item.notes ? 'Notes and files' : 'Details'}
      </button>
      <select
        aria-label={`Status of ${item.title}`}
        value={item.status}
        onChange={(event) => change.mutate({ status: event.target.value })}
        className="min-h-9 rounded-lg border border-border-strong bg-surface px-2 text-[13px]"
      >
        {STATUS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
      </select>
      {!item.template_key && (
        <button type="button" onClick={() => window.confirm(`Remove “${item.title}”?`) && remove.mutate(undefined)} className="text-xs text-text-muted hover:text-danger">Remove</button>
      )}
      {(change.error || remove.error) && <Notice tone="danger">{(change.error ?? remove.error)!.message}</Notice>}
      {open && <Detail item={item} save={(body, done) => change.mutate(body, { onSuccess: done })} />}
    </li>
  )
}

function Adder({ phase }: { phase: (typeof PHASES)[number]['value'] }) {
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [due, setDue] = useState('')
  const add = useAction(() => call(api.POST('/api/visa', { body: asInput({ title, phase, due_date: due || null }) })))
  if (!open) return <button type="button" onClick={() => setOpen(true)} className="text-[13px] font-medium text-accent">Add a step</button>
  return (
    <form
      className="grid gap-3 rounded-xl border border-border-strong bg-background p-3 sm:grid-cols-2"
      onSubmit={(event) => {
        event.preventDefault()
        add.mutate(undefined, { onSuccess: () => { setTitle(''); setDue(''); setOpen(false) } })
      }}
    >
      <Field label="Step" required value={title} onChange={(e) => setTitle(e.target.value)} />
      <Field label="Date" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
      {add.error && <Notice tone="danger">{add.error.message}</Notice>}
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" busy={add.isPending}>Add</Button>
        <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
      </div>
    </form>
  )
}

export function Visa() {
  const visa = useVisa()
  if (visa.error) return <ErrorState error={visa.error} onRetry={() => void visa.refetch()} />
  if (!visa.data) return <Loading />
  const { items, country, intake_start } = visa.data
  const closed = items.filter((i) => i.status === 'done' || i.status === 'not_needed').length
  const next = items.find((i) => i.status === 'todo' || i.status === 'in_progress')
  return (
    <div className="space-y-6">
      <PageHeader title="Visa and relocation">
        <Link to="/copilot?screen=visa" className={headButton('outline')}>Ask about this</Link>
      </PageHeader>
      <p className="text-[13px] text-text-muted">
        {countryName(country)} checklist.{' '}
        {intake_start
          ? `Dates count back from the start of term (${formatDay(intake_start)}).`
          : <>Choose your intake in <Link to="/profile/preferences" className="text-accent">preferences</Link> to get dates.</>}{' '}
        This helps you organise; it is not immigration advice, so check each official page.
      </p>
      {items.length > 0 && (
        <p className="text-[13px] font-medium">
          {closed} of {items.length} done{next && ` · next: ${next.title}`}
        </p>
      )}
      {!items.length ? (
        <EmptyState icon={IdCard} title="No steps yet">The checklist is made the first time you open this page.</EmptyState>
      ) : (
        PHASES.map((phase) => (
          <section key={phase.value} className="space-y-2">
            <h2 className="font-serif text-lg font-medium">{phase.label}</h2>
            <ul className="divide-y divide-border border-y border-border">
              {items.filter((i) => i.phase === phase.value).map((i) => <Row key={i.id} item={i} />)}
            </ul>
            <Adder phase={phase.value} />
          </section>
        ))
      )}
    </div>
  )
}
