import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Select, TextArea } from '../../../components/form'
import { headButton, Pill } from '../../../components/layout'
import { TaskSheet } from '../../../components/TaskSheet'
import { Button, Field, Notice } from '../../../components/ui'
import { api, call } from '../../../lib/api'
import { asInput } from '../../../lib/profile'
import {
  categoryName, formatDay, OUTCOMES, STAGES, useAction, useActivity, useProgrammeChange, type OfferIn, type Task,
} from '../../../lib/planner'
import { Block, empty, type Detail } from './shared'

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
    <li key={t.id} className="flex items-start gap-3 py-2">
      <input
        type="checkbox"
        aria-label={`Done: ${t.title}`}
        checked={t.done}
        disabled={!t.done && t.blocked_by.length > 0}
        onChange={() => {
          // The app can see the work is not done; say so before it is ticked by hand.
          if (!t.done && t.evidence && !window.confirm(`${t.evidence} Mark it done anyway?`)) return
          done.mutate({ id: t.id, done: t.done })
        }}
        className="mt-1 size-4 accent-accent"
      />
      <button type="button" onClick={() => setSheet({ task: t })} className="min-w-0 flex-1 text-left">
        <span className={`block text-compact font-medium ${t.done ? 'text-text-muted line-through' : ''}`}>{t.title}</span>
        <span className="block text-xs text-text-muted">
          {t.done && t.done_at ? `Done ${formatDay(t.done_at.slice(0, 10))}` : formatDay(t.due_date)} · {categoryName(t.category)}
          {t.blocked_by.length > 0 && !t.done && ` · waits for ${t.blocked_by.join('; ')}`}
          {t.auto_done && t.done && ' · ticked by the app'}
          {!t.done && t.evidence && ` · ${t.evidence}`}
        </span>
      </button>
      {t.priority === 'high' && !t.done && <Pill tone="warning">High</Pill>}
    </li>
  )
  return (
    <Block title="Tasks" aside={`${open.length} open`} intro="Steps counted back from the deadline, or your own.">
      {p.tasks.length ? (
        <>
          {open.length ? (
            <ul className="divide-y divide-border border-y border-border">{open.map(row)}</ul>
          ) : (
            empty('No open tasks.')
          )}
          {finished.length > 0 && (
            <details>
              <summary className="flex min-h-9 cursor-pointer items-center text-compact font-medium text-text-muted">Completed ({finished.length})</summary>
              <ul className="divide-y divide-border border-y border-border">{finished.map(row)}</ul>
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
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={!p.deadline || timeline.isPending} onClick={() => timeline.mutate(true)} className={`${headButton('outline')} disabled:opacity-50`}>
          Build timeline from deadline
        </button>
        <button type="button" disabled={!p.deadline || timeline.isPending} onClick={() => timeline.mutate(false)} className={`${headButton('outline')} disabled:opacity-50`}>
          Task for the deadline
        </button>
        <button type="button" onClick={() => setSheet({})} className={headButton('outline')}>
          <Plus aria-hidden className="size-4" /> Add task
        </button>
      </div>
      {!p.deadline && <p className="text-xs text-text-muted">Set the programme’s deadline to build a timeline.</p>}
      {sheet && <TaskSheet task={sheet.task} defaults={{ application_id: p.application_id, category: 'application' }} onClose={() => setSheet(null)} />}
    </Block>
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
    <Block title="Decision" intro="Record what the university answered. An admission can be accepted or declined here.">
      {p.offers.length ? (
        <ul className="divide-y divide-border border-y border-border">
          {p.offers.map((o) => (
            <li key={o.id} className="space-y-2 py-3 text-compact">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium">{OUTCOMES[o.decision]}{o.received_on && ` · ${formatDay(o.received_on)}`}</span>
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
      {adding ? (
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
      ) : (
        <button type="button" onClick={() => setAdding(true)} className={headButton(p.offers.length ? 'outline' : 'primary')}>
          <Plus aria-hidden className="size-4" /> Record a decision
        </button>
      )}
    </Block>
  )
}

function History({ p }: { p: Detail }) {
  return (
    <Block title="History" defaultOpen={false}>
      <ul className="divide-y divide-border border-y border-border text-compact">
        {p.history.map((h) => (
          <li key={h.id} className="flex flex-wrap justify-between gap-2 py-2">
            <span>
              {h.from_status ? `${STAGES.find((s) => s.value === h.from_status)?.label} → ` : 'Added as '}
              {STAGES.find((s) => s.value === h.to_status)?.label}
              {h.note && <span className="text-text-muted"> · {h.note}</span>}
            </span>
            <span className="text-text-muted">{formatDay(h.created_at.slice(0, 10))}</span>
          </li>
        ))}
      </ul>
    </Block>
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
    <Block title="What changed" defaultOpen={false} intro="What the app and your files changed. Automatic ones are marked.">
      <ul className="divide-y divide-border border-y border-border text-compact">
        {[...groups.values()].slice(0, 10).map((rows) => {
          const [first] = rows
          const day = <span className="text-text-muted">{formatDay(first.created_at.slice(0, 10))}</span>
          const mark = first.automatic && <Pill tone="neutral">Automatic</Pill>
          return (
            <li key={first.id} className="py-2">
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
    </Block>
  )
}

export function ProgressTab({ p }: { p: Detail }) {
  return (
    <div className="space-y-6">
      <Tasks p={p} />
      <Offers p={p} />
      <History p={p} />
      <Changes p={p} />
    </div>
  )
}
