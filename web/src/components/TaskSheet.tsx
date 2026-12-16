// Add, edit, postpone, complete or delete one task. Used by the calendar and a programme.
import { X } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { api, call } from '../lib/api'
import { asInput } from '../lib/profile'
import {
  CATEGORIES, isoDay, parseDay, useAction, useProgrammes, useTasks, type Task, type TaskIn,
} from '../lib/planner'
import { Select, TextArea } from './form'
import { COMPACT, Panel } from './layout'
import { Button, Field, Notice } from './ui'

const REMINDERS = [
  { value: '', label: 'No reminder' },
  { value: '0', label: 'At the time' },
  { value: '60', label: '1 hour before' },
  { value: '1440', label: '1 day before' },
  { value: '2880', label: '2 days before' },
  { value: '10080', label: '1 week before' },
]

export const deviceZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'

function zones(current: string) {
  const known = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : []
  return [...new Set(['UTC', current, ...known])]
}

export function TaskSheet({
  task,
  defaults,
  onClose,
}: {
  task?: Task
  defaults?: Partial<TaskIn>
  onClose: () => void
}) {
  const programmes = useProgrammes()
  const tasks = useTasks()
  const [draft, setDraft] = useState({
    title: task?.title ?? defaults?.title ?? '',
    notes: task?.notes ?? '',
    due_date: task?.due_date ?? defaults?.due_date ?? isoDay(new Date()),
    due_time: task?.due_time?.slice(0, 5) ?? '',
    timezone: task?.timezone ?? deviceZone(),
    remind_minutes: task?.remind_minutes === null || task?.remind_minutes === undefined ? '' : String(task.remind_minutes),
    priority: task?.priority ?? 'normal',
    category: task?.category ?? defaults?.category ?? 'other',
    recurrence: task?.recurrence ?? 'none',
    recurrence_until: task?.recurrence_until ?? '',
    application_id: task?.application_id ?? defaults?.application_id ?? '',
    depends_on: task?.depends_on ?? [],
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

  const save = useAction((body: TaskIn) =>
    task
      ? call(api.PATCH('/api/tasks/{task_id}', { params: { path: { task_id: task.id } }, body }))
      : call(api.POST('/api/tasks', { body })),
  )
  const finish = useAction((action: 'complete' | 'reopen') =>
    call(
      api.POST(action === 'complete' ? '/api/tasks/{task_id}/complete' : '/api/tasks/{task_id}/reopen', {
        params: { path: { task_id: task!.id } },
      }),
    ),
  )
  const remove = useAction(() =>
    call(api.DELETE('/api/tasks/{task_id}', { params: { path: { task_id: task!.id } } })),
  )

  const error = save.error ?? finish.error ?? remove.error

  function submit(event: FormEvent) {
    event.preventDefault()
    save.mutate(asInput({ ...draft, remind_minutes: draft.remind_minutes === '' ? null : Number(draft.remind_minutes) }) as TaskIn, {
      onSuccess: onClose,
    })
  }

  function postpone(days: number) {
    const moved = parseDay(draft.due_date)
    moved.setDate(moved.getDate() + days)
    set({ due_date: isoDay(moved) })
  }

  const others = (tasks.data ?? []).filter((t) => t.id !== task?.id && !t.done)

  const title = task ? 'Edit task' : 'Add task'
  const small = 'min-h-9 px-3 text-[13px]'
  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-overlay sm:items-center sm:p-4">
      <form
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onSubmit={submit}
        className={`flex max-h-dvh w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-border bg-background text-[13px] sm:max-h-[90dvh] sm:rounded-2xl ${COMPACT}`}
      >
        <header className="flex items-start justify-between gap-3 border-b border-border bg-surface px-5 py-3">
          <div>
            <h2 className="font-serif text-lg font-medium">{title}</h2>
            <p className="text-xs text-text-muted">Only the title and date are needed.</p>
          </div>
          <button type="button" aria-label="Close" onClick={onClose} className="-mr-2 flex size-9 items-center justify-center rounded-lg text-text-muted hover:text-text">
            <X aria-hidden className="size-5" />
          </button>
        </header>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 [scrollbar-width:thin]">
          <Panel title="What it is">
            <Field label="Title" required autoFocus {...field('title')} />
            <div className="grid gap-3 sm:grid-cols-2">
              <Select label="Category" {...field('category')}>
                {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </Select>
              <Select label="Priority" {...field('priority')}>
                <option value="low">Low</option>
                <option value="normal">Normal</option>
                <option value="high">High</option>
              </Select>
            </div>
          </Panel>

          <Panel title="When">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Date" type="date" required {...field('due_date')} />
              <Field label="Time (optional)" type="time" {...field('due_time')} />
              <Select label="Time zone" {...field('timezone')}>
                {zones(draft.timezone).map((z) => <option key={z}>{z}</option>)}
              </Select>
              <Select label="Reminder" {...field('remind_minutes')}>
                {REMINDERS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
              </Select>
              <Select label="Repeats" {...field('recurrence')}>
                <option value="none">Does not repeat</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
              </Select>
              {draft.recurrence !== 'none' && <Field label="Repeat until" type="date" {...field('recurrence_until')} />}
            </div>
            {task && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-text-muted">Postpone</span>
                <Button variant="secondary" className={small} onClick={() => postpone(1)}>1 day</Button>
                <Button variant="secondary" className={small} onClick={() => postpone(7)}>1 week</Button>
              </div>
            )}
          </Panel>

          <Panel title="Belongs to" note="Link it to an application to see it on that programme.">
            <Select label="Application" {...field('application_id')}>
              <option value="">None</option>
              {(programmes.data?.programmes ?? []).map((p) => (
                <option key={p.application_id} value={p.application_id}>{p.university.name} · {p.name}</option>
              ))}
            </Select>
            {others.length > 0 && (
              <fieldset className="space-y-1">
                <legend className="text-xs text-text-muted">Waits for</legend>
                <div className="max-h-32 space-y-0.5 overflow-y-auto rounded-lg border border-border bg-surface-muted p-2 [scrollbar-width:thin]">
                  {others.map((t) => (
                    <label key={t.id} className="flex min-h-8 items-center gap-2 text-[13px]">
                      <input
                        type="checkbox"
                        className="size-4 accent-accent"
                        checked={draft.depends_on.includes(t.id)}
                        onChange={(event) =>
                          set({ depends_on: event.target.checked ? [...draft.depends_on, t.id] : draft.depends_on.filter((x) => x !== t.id) })
                        }
                      />
                      {t.title}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
          </Panel>

          <Panel title="Notes">
            <TextArea label="Notes" {...field('notes')} />
          </Panel>
        </div>

        <footer className="space-y-2 border-t border-border bg-surface px-5 py-3">
          {task && task.blocked_by.length > 0 && !task.done && (
            <p className="text-xs text-text-muted">Waiting for: {task.blocked_by.join('; ')}.</p>
          )}
          {error && <Notice tone="danger">{error.message}</Notice>}
          <div className="flex flex-wrap items-center gap-2">
            {task && (
              <Button
                variant="secondary"
                className={small}
                busy={remove.isPending}
                onClick={() => window.confirm(`Delete “${task.title}”?`) && remove.mutate(undefined, { onSuccess: onClose })}
              >
                Delete
              </Button>
            )}
            <span className="flex-1" />
            {task && (
              <Button
                variant="secondary"
                className={small}
                busy={finish.isPending}
                onClick={() => {
                  if (!task.done && task.evidence && !window.confirm(`${task.evidence} Mark it done anyway?`)) return
                  finish.mutate(task.done ? 'reopen' : 'complete', { onSuccess: onClose })
                }}
              >
                {task.done ? 'Reopen' : 'Mark done'}
              </Button>
            )}
            <Button variant="secondary" className={small} onClick={onClose}>Cancel</Button>
            <Button type="submit" className="min-h-9 px-4 text-[13px]" busy={save.isPending}>Save</Button>
          </div>
        </footer>
      </form>
    </div>
  )
}
