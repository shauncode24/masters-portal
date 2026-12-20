import { CalendarDays, Check, Plus } from 'lucide-react'
import { useState } from 'react'
import { Select, TextArea } from '../../../components/form'
import { headButton, Pill } from '../../../components/layout'
import { TaskSheet } from '../../../components/TaskSheet'
import { Button, Field, Notice } from '../../../components/ui'
import { api, call } from '../../../lib/api'
import { asInput } from '../../../lib/profile'
import {
  categoryName, daysWords, formatDay, OUTCOMES, parseDay, STAGES, useAction, useActivity, useProgrammeChange, type OfferIn, type Task,
} from '../../../lib/planner'
import { empty, Plain, SubTabs, useSub, type Detail } from './shared'

const shortDay = (iso: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(parseDay(iso))

// "Collect the certificate" reads on as "collect the certificate"; "IELTS retake" keeps its capitals.
const lowerFirst = (s: string) => (/^[A-Z][a-z ]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s)

function Tasks({ p }: { p: Detail }) {
  const [sheet, setSheet] = useState<{ task?: Task } | null>(null)
  const timeline = useAction((full: boolean) =>
    call(api.POST('/api/applications/{application_id}/timeline', { params: { path: { application_id: p.application_id } }, body: { full } })),
  )
  const done = useAction(({ id, done }: { id: string; done: boolean }) =>
    call(api.POST(done ? '/api/tasks/{task_id}/reopen' : '/api/tasks/{task_id}/complete', { params: { path: { task_id: id } } })),
  )
  const open = p.tasks.filter((t) => !t.done)
  const finished = p.tasks.filter((t) => t.done)
  const row = (t: Task) => (
    <li key={t.id} className="flex items-start gap-5 border-t border-border py-4">
      <span className="relative mt-0.5 size-6 shrink-0">
        <input
          type="checkbox"
          aria-label={`Done: ${t.title}`}
          checked={t.done}
          disabled={!t.done && t.blocked_by.length > 0}
          onChange={() => {
            if (!t.done && t.evidence && !window.confirm(`${t.evidence} Mark it done anyway?`)) return
            done.mutate({ id: t.id, done: t.done })
          }}
          className="peer size-6 min-h-6! cursor-pointer appearance-none rounded-full border border-border-strong bg-surface checked:border-accent checked:bg-accent"
        />
        <Check aria-hidden className="pointer-events-none absolute inset-1 hidden size-4 text-on-accent peer-checked:block" />
      </span>
      <button type="button" onClick={() => setSheet({ task: t })} className="min-w-0 flex-1 text-left">
        <span className={`flex flex-wrap items-center gap-2 text-sm font-medium ${t.done ? 'text-text-muted line-through' : ''}`}>
          {t.title}
          {t.priority === 'high' && !t.done && <Pill tone="danger">High</Pill>}
        </span>
        <span className="block text-compact text-text-muted">
          {categoryName(t.category)}
          {t.auto_done && ' · Ticked by the app'}
          {t.blocked_by.length > 0 && !t.done && (t.blocked_by.length > 1 ? ` · Waits for ${t.blocked_by.length} tasks` : ` · Waits for: ${lowerFirst(t.blocked_by[0])}`)}
          {t.done && t.done_at && ` · Done ${formatDay(t.done_at.slice(0, 10))}`}
        </span>
        {!t.done && t.evidence && <span className="block text-compact text-warning">{t.evidence}</span>}
      </button>
      <span className="shrink-0 text-compact tabular-nums text-text-muted">{shortDay(t.due_date)}</span>
    </li>
  )
  return (
    <Plain
      title="Tasks"
      alignEnd
      intro={`${open.length} open · ${finished.length} completed`}
      aside={
        <>
          <button type="button" disabled={!p.deadline || timeline.isPending} onClick={() => timeline.mutate(true)} className={`${headButton('outline')} disabled:opacity-50`}>
            <CalendarDays aria-hidden className="size-4" /> Build timeline from deadline
          </button>
          <button type="button" onClick={() => setSheet({})} className={headButton('primary')}>
            <Plus aria-hidden className="size-4" /> Add task
          </button>
        </>
      }
    >
      {p.tasks.length ? (
        <>
          {open.length ? <ul className="border-b border-border">{open.map(row)}</ul> : empty('No open tasks.')}
          {finished.length > 0 && (
            <details>
              <summary className="flex min-h-9 cursor-pointer items-center text-compact font-medium text-text-muted">Completed ({finished.length})</summary>
              <ul className="border-b border-border">{finished.map(row)}</ul>
            </details>
          )}
        </>
      ) : (
        empty('No tasks yet. Build a timeline counted back from the deadline, or add your own.')
      )}
      {(done.error || timeline.error) && <Notice tone="danger">{(done.error ?? timeline.error)!.message}</Notice>}
      {timeline.data && (
        <p role="status" className="text-xs text-text-muted">
          {timeline.data.created} added{timeline.data.skipped ? `, ${timeline.data.skipped} skipped (already there or already past)` : ''}.
        </p>
      )}
      {!p.deadline && <p className="text-xs text-text-muted">Set the programme’s deadline to build a timeline.</p>}
      {sheet && <TaskSheet task={sheet.task} defaults={{ application_id: p.application_id, category: 'application' }} onClose={() => setSheet(null)} />}
    </Plain>
  )
}

const DATE_NOTE: Record<string, string> = { opens_on: 'a milestone', decision_date: 'a decision date, not a deadline' }

function Dates({ p }: { p: Detail }) {
  // The application deadline is the one to plan around; once it has passed, the next one is.
  const ahead = p.key_dates.filter((d) => d.days_left >= 0 && !DATE_NOTE[d.key])
  const nearest = ahead.find((d) => d.key === 'deadline') ?? ahead[0]
  return (
    <Plain title="Dates">
      {p.key_dates.length ? (
        <ol className="ml-2.5 border-l border-border">
          {p.key_dates.map((d) => (
            <li key={d.key + d.date} className={`relative flex flex-wrap items-baseline gap-x-6 gap-y-1 py-4 pl-9 text-compact ${d.days_left < 0 ? 'text-text-muted' : ''}`}>
              <span aria-hidden className={`absolute top-[1.1rem] -left-[6.5px] size-3 rounded-full border-2 ${d === nearest ? 'border-accent bg-accent' : d.days_left < 0 ? 'border-border-strong bg-border-strong' : 'border-border-strong bg-surface'}`} />
              <span className="w-32 shrink-0 tabular-nums text-text-muted">{formatDay(d.date)}</span>
              <span className={`min-w-0 flex-1 text-sm ${d === nearest ? 'font-semibold text-text' : ''}`}>
                {d.label}
                {DATE_NOTE[d.key] && <span className="ml-2 text-xs font-normal text-text-muted">{DATE_NOTE[d.key]}</span>}
              </span>
              {d === nearest ? (
                <span className="rounded-full bg-warning/15 px-3 py-1 text-xs font-medium text-warning">Next deadline · {daysWords(d.days_left)}</span>
              ) : (
                <span className="text-text-muted">{daysWords(d.days_left)}</span>
              )}
            </li>
          ))}
        </ol>
      ) : (
        empty('No dates yet. Add the deadlines with Edit and each one appears in the calendar.')
      )}
    </Plain>
  )
}

function Offers({ p }: { p: Detail }) {
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState({ decision: 'admitted', received_on: '', conditions: '', response_deadline: '', scholarship: '' })
  const field = (key: keyof typeof draft) => ({
    value: draft[key],
    onChange: (event: { target: { value: string } }) => setDraft((d) => ({ ...d, [key]: event.target.value })),
  })
  const add = useProgrammeChange((body: OfferIn) =>
    call(api.POST('/api/applications/{application_id}/offers', { params: { path: { application_id: p.application_id } }, body })),
  )
  const answer = useProgrammeChange(({ id, response }: { id: string; response: OfferIn['response'] }) =>
    call(api.PATCH('/api/offers/{offer_id}', { params: { path: { offer_id: id } }, body: { response } })),
  )
  const remove = useProgrammeChange((id: string) => call(api.DELETE('/api/offers/{offer_id}', { params: { path: { offer_id: id } } })))
  return (
    <Plain
      title="Decision"
      intro="Record what the university answered. An admission can be accepted or declined here."
      alignEnd
      aside={
        <button type="button" onClick={() => setAdding(!adding)} className={headButton('primary')}>
          <Plus aria-hidden className="size-4" /> Record a decision
        </button>
      }
    >
      {p.offers.length ? (
        <ul className="divide-y divide-border border-y border-border">
          {p.offers.map((o) => (
            <li key={o.id} className="space-y-2 py-4 text-compact">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-medium">{OUTCOMES[o.decision]}{o.received_on && ` · ${formatDay(o.received_on)}`}</span>
                <Pill tone={o.response === 'accepted' ? 'success' : o.response === 'declined' ? 'neutral' : 'warning'}>
                  {o.response === 'pending' ? 'Reply pending' : o.response === 'accepted' ? 'Accepted' : 'Declined'}
                </Pill>
              </div>
              {o.conditions && <p className="text-text-muted">Conditions: {o.conditions}</p>}
              {o.scholarship && <p className="text-text-muted">Scholarship: {o.scholarship}</p>}
              {o.response_deadline && <p className="text-text-muted">Reply by {formatDay(o.response_deadline)}</p>}
              <div className="flex flex-wrap gap-2">
                {o.decision === 'admitted' && (['accepted', 'declined', 'pending'] as const).filter((r) => r !== o.response).map((r) => (
                  <Button key={r} variant="secondary" size="sm" onClick={() => answer.mutate({ id: o.id, response: r })}>
                    {r === 'accepted' ? 'Accept' : r === 'declined' ? 'Decline' : 'Mark pending'}
                  </Button>
                ))}
                <Button variant="dangerOutline" size="sm" onClick={() => window.confirm('Remove this decision?') && remove.mutate(o.id)}>Remove</Button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        empty('No decision recorded yet.')
      )}
      {adding && (
        <form
          className="grid gap-3 rounded-lg border border-border-strong bg-background p-4 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault()
            add.mutate(asInput(draft) as OfferIn, { onSuccess: () => setAdding(false) })
          }}
        >
          <Select label="Decision" {...field('decision')}>
            <option value="admitted">Admitted</option>
            <option value="waitlisted">Waitlisted</option>
            <option value="rejected">Rejected</option>
          </Select>
          <Field label="Received on" type="date" {...field('received_on')} />
          <Field label="Reply by" type="date" {...field('response_deadline')} />
          <Field label="Scholarship offered" {...field('scholarship')} />
          <div className="sm:col-span-2"><TextArea label="Conditions" {...field('conditions')} /></div>
          {add.error && <div className="sm:col-span-2"><Notice tone="danger">{add.error.message}</Notice></div>}
          <div className="flex gap-2 sm:col-span-2">
            <Button type="submit" busy={add.isPending}>Save decision</Button>
            <Button variant="secondary" onClick={() => setAdding(false)}>Cancel</Button>
          </div>
        </form>
      )}
    </Plain>
  )
}

function History({ p }: { p: Detail }) {
  return (
    <Plain title="History">
      <ul className="divide-y divide-border border-y border-border text-compact">
        {p.history.map((h) => (
          <li key={h.id} className="flex flex-wrap justify-between gap-2 py-4">
            <span>
              {h.from_status ? `${STAGES.find((s) => s.value === h.from_status)?.label} → ` : 'Added as '}
              {STAGES.find((s) => s.value === h.to_status)?.label}
              {h.note && <span className="text-text-muted"> · {h.note}</span>}
            </span>
            <span className="text-text-muted">{formatDay(h.created_at.slice(0, 10))}</span>
          </li>
        ))}
      </ul>
    </Plain>
  )
}

// Ticks are in the task list and stage changes in History; neither is repeated here.
const ELSEWHERE = ['auto.task_done', 'auto.task_reopened', 'application.status']
const GROUPED: Record<string, (n: number) => string> = {
  'auto.document_drafted': (n) => `Updated ${n} document statuses`,
  'auto.document_reset': (n) => `Set ${n} documents back to not started`,
  'auto.checklist': (n) => `Changed the document checklist ${n} times`,
  'document.uploaded': (n) => `${n} files uploaded`,
}

function Changes({ p }: { p: Detail }) {
  const feed = (useActivity(p.id).data ?? []).filter((a) => !ELSEWHERE.includes(a.action))
  if (!feed.length) return null
  // The same kind of event on the same day reads as one line.
  const groups = new Map<string, typeof feed>()
  for (const a of feed) {
    const key = a.action in GROUPED ? `${a.action}|${a.created_at.slice(0, 10)}` : a.id
    groups.set(key, [...(groups.get(key) ?? []), a])
  }
  return (
    <Plain title="What changed" intro="What the app and your files changed. Automatic ones are marked.">
      <ul className="divide-y divide-border border-y border-border text-compact">
        {[...groups.values()].slice(0, 10).map((rows) => {
          const [first] = rows
          const day = <span className="text-text-muted">{formatDay(first.created_at.slice(0, 10))}</span>
          const mark = first.automatic && <Pill tone="neutral">Automatic</Pill>
          return (
            <li key={first.id} className="py-4">
              {rows.length === 1 ? (
                <div className="flex flex-wrap justify-between gap-2"><span>{mark} {first.message}</span>{day}</div>
              ) : (
                <details>
                  <summary className="flex cursor-pointer flex-wrap justify-between gap-2">
                    <span>{mark} {GROUPED[first.action](rows.length)}</span>{day}
                  </summary>
                  <ul className="list-disc space-y-1 pt-1 pl-5 text-text-muted">{rows.map((a) => <li key={a.id}>{a.message}</li>)}</ul>
                </details>
              )}
            </li>
          )
        })}
      </ul>
    </Plain>
  )
}

const SUBS = ['tasks', 'dates'] as const
// A centred column, so a row's date stays near its title on a wide screen.
const COLUMN = 'mx-auto w-full max-w-[85rem] space-y-10'

export function ProgressTab({ p }: { p: Detail }) {
  const [sub, setSub] = useSub(SUBS)
  return (
    <div className={COLUMN}>
      <SubTabs value={sub} onChange={setSub} items={[{ key: 'tasks', label: 'Tasks' }, { key: 'dates', label: 'Dates' }]} />
      {sub === 'tasks' ? <Tasks p={p} /> : <Dates p={p} />}
    </div>
  )
}

const DECISION_SUBS = ['decision', 'history'] as const

export function DecisionTab({ p }: { p: Detail }) {
  const [sub, setSub] = useSub(DECISION_SUBS)
  return (
    <div className={COLUMN}>
      <SubTabs value={sub} onChange={setSub} items={[{ key: 'decision', label: 'Decision' }, { key: 'history', label: 'History' }]} />
      {sub === 'decision' ? (
        <Offers p={p} />
      ) : (
        <>
          <History p={p} />
          <Changes p={p} />
        </>
      )}
    </div>
  )
}
