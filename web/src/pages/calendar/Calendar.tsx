import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { CountryToggle } from '../../components/CountryToggle'
import { controlClass, ErrorState, Loading } from '../../components/ui'
import { headButton, PageHead } from '../../components/layout'
import { deviceZone, TaskSheet } from '../../components/TaskSheet'
import { countryName } from '../../lib/countries'
import { useAccount } from '../../lib/me'
import {
  CATEGORIES, isoDay, parseDay, useCalendar, useProgrammes, useTasks, type CalendarItem, type Category,
  type Task,
} from '../../lib/planner'
import { useWide } from '../../lib/useWide'

type View = 'month' | 'week' | 'agenda'
const VIEWS: { value: View; label: string }[] = [
  { value: 'month', label: 'Month' },
  { value: 'week', label: 'Week' },
  { value: 'agenda', label: 'Agenda' },
]
const AGENDA_DAYS = 90

const addDays = (date: Date, days: number) => {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}
const mondayOf = (date: Date) => addDays(date, -((date.getDay() + 6) % 7))
const monthName = (date: Date) => new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' }).format(date)
const shortDay = (date: Date) => new Intl.DateTimeFormat('en-GB', { weekday: 'short' }).format(date)
const timeText = (item: CalendarItem) => (item.time ? item.time.slice(0, 5) : '')

const KIND_STYLE: Record<CalendarItem['kind'], string> = {
  task: 'bg-surface-muted text-text',
  deadline: 'bg-danger/12 text-danger',
  opens: 'bg-success/12 text-success',
  test: 'bg-accent/12 text-accent',
  offer: 'bg-warning/15 text-warning',
  expense: 'bg-warning/15 text-warning',
}

function Chip({ item, tasks, open }: { item: CalendarItem; tasks: Task[]; open: (task: Task) => void }) {
  const overdue = item.kind === 'task' && !item.done && item.date < isoDay(new Date())
  const style = `block w-full truncate rounded-md px-2 py-1 text-left text-xs ${overdue ? 'bg-danger/12 text-danger' : KIND_STYLE[item.kind]} ${item.done ? 'line-through opacity-70' : ''}`
  const label = `${timeText(item) ? `${timeText(item)} ` : ''}${item.title}`
  const task = item.task_id ? tasks.find((t) => t.id === item.task_id) : undefined
  return task ? (
    <button type="button" onClick={() => open(task)} className={style} title={label}>{label}</button>
  ) : (
    <Link to={item.to} className={style} title={label}>{label}</Link>
  )
}

function Line({ item, tasks, open }: { item: CalendarItem; tasks: Task[]; open: (task: Task) => void }) {
  const task = item.task_id ? tasks.find((t) => t.id === item.task_id) : undefined
  const body = (
    <>
      <span className={`block text-[13px] font-medium ${item.done ? 'text-text-muted line-through' : ''}`}>{item.title}</span>
      <span className="block text-xs text-text-muted">
        {[timeText(item), item.subtitle, item.blocked && !item.done ? 'Waiting on another task' : null].filter(Boolean).join(' · ') || ' '}
      </span>
    </>
  )
  return task ? (
    <button type="button" onClick={() => open(task)} className="min-h-11 w-full text-left">{body}</button>
  ) : (
    <Link to={item.to} className="block min-h-11 w-full">{body}</Link>
  )
}

function Agenda({ items, tasks, open }: { items: CalendarItem[]; tasks: Task[]; open: (task: Task) => void }) {
  const days = useMemo(() => {
    const byDay = new Map<string, CalendarItem[]>()
    for (const item of items) byDay.set(item.date, [...(byDay.get(item.date) ?? []), item])
    return [...byDay]
  }, [items])
  if (!days.length) return <p className="border-t border-border pt-3 text-[13px] text-text-muted">Nothing scheduled in this period.</p>
  let month = ''
  return (
    <div className="border-t border-border">
      {days.map(([iso, list]) => {
        const date = parseDay(iso)
        const heading = monthName(date)
        const first = heading !== month
        month = heading
        return (
          <div key={iso}>
            {first && <p className="pt-4 pb-1 text-xs text-text-muted">{heading}</p>}
            <div className="flex gap-4 border-b border-border py-3">
              <span className="w-9 shrink-0 text-center leading-tight">
                <span className="block font-serif text-lg">{date.getDate()}</span>
                <span className="block text-[11px] text-text-muted">{shortDay(date)}</span>
              </span>
              <ul className="min-w-0 flex-1 space-y-1">
                {list.map((item) => <li key={item.key}><Line item={item} tasks={tasks} open={open} /></li>)}
              </ul>
            </div>
          </div>
        )
      })}
    </div>
  )
}

function Month({ anchor, items, tasks, open, add }: { anchor: Date; items: CalendarItem[]; tasks: Task[]; open: (task: Task) => void; add: (iso: string) => void }) {
  const [picked, setPicked] = useState<string | null>(null)
  const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1)
  const start = mondayOf(first)
  const today = isoDay(new Date())
  const cells = Array.from({ length: 42 }, (_, i) => addDays(start, i))
  const by = (iso: string) => items.filter((i) => i.date === iso)
  const selected = picked ?? (cells.some((c) => isoDay(c) === today) ? today : isoDay(first))

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-7 border-t border-l border-border text-xs">
        {cells.slice(0, 7).map((c) => (
          <div key={isoDay(c)} className="border-r border-b border-border bg-surface-muted px-2 py-1.5 text-text-muted">{shortDay(c)}</div>
        ))}
        {cells.map((c) => {
          const iso = isoDay(c)
          const list = by(iso)
          const inMonth = c.getMonth() === first.getMonth()
          return (
            <div
              key={iso}
              className={`min-h-16 space-y-1 border-r border-b border-border p-1 sm:min-h-24 ${inMonth ? '' : 'bg-surface-muted/50 text-text-muted'} ${iso === selected ? 'outline-2 -outline-offset-2 outline-accent' : ''}`}
            >
              <button type="button" onClick={() => setPicked(iso)} aria-label={`${c.getDate()} ${monthName(c)}, ${list.length} items`} className="flex min-h-6 w-full items-center justify-between px-1 text-left">
                <span className={`text-xs tabular-nums ${iso === today ? 'rounded-full bg-text px-1.5 font-semibold text-surface' : ''}`}>{c.getDate()}</span>
                {list.length > 0 && <span className="text-[11px] text-text-muted sm:hidden">{list.length}</span>}
              </button>
              <div className="hidden space-y-1 sm:block">
                {list.slice(0, 3).map((item) => <Chip key={item.key} item={item} tasks={tasks} open={open} />)}
                {list.length > 3 && (
                  <button type="button" onClick={() => setPicked(iso)} className="px-1 text-[11px] text-text-muted">+{list.length - 3} more</button>
                )}
              </div>
            </div>
          )
        })}
      </div>
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-lg font-medium">{new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).format(parseDay(selected))}</h2>
          <button type="button" onClick={() => add(selected)} className={headButton('outline')}><Plus aria-hidden className="size-4" /> Add task</button>
        </div>
        {by(selected).length ? (
          <ul className="divide-y divide-border border-y border-border">
            {by(selected).map((item) => <li key={item.key}><Line item={item} tasks={tasks} open={open} /></li>)}
          </ul>
        ) : (
          <p className="border-t border-border pt-3 text-[13px] text-text-muted">Nothing on this day.</p>
        )}
      </section>
    </div>
  )
}

function Week({ anchor, items, tasks, open }: { anchor: Date; items: CalendarItem[]; tasks: Task[]; open: (task: Task) => void }) {
  const today = isoDay(new Date())
  return (
    <div className="grid gap-px overflow-hidden rounded-xl border border-border bg-border lg:grid-cols-7">
      {Array.from({ length: 7 }, (_, i) => addDays(mondayOf(anchor), i)).map((d) => {
        const iso = isoDay(d)
        const list = items.filter((x) => x.date === iso)
        return (
          <div key={iso} className="min-h-24 space-y-2 bg-surface p-3 lg:min-h-64">
            <p className={`text-xs ${iso === today ? 'font-semibold text-text' : 'text-text-muted'}`}>
              {shortDay(d)} <span className="font-serif text-base">{d.getDate()}</span>
            </p>
            <div className="space-y-1">
              {list.map((item) => <Chip key={item.key} item={item} tasks={tasks} open={open} />)}
            </div>
          </div>
        )
      })}
    </div>
  )
}

export function Calendar() {
  const { preferences } = useAccount()
  const wide = useWide()
  const [view, setView] = useState<View>(wide ? 'month' : 'agenda')
  const [anchor, setAnchor] = useState(() => new Date())
  const [category, setCategory] = useState<Category | ''>('')
  const [university, setUniversity] = useState('')
  const [scope, setScope] = useState<'country' | 'all'>('country')
  const [sheet, setSheet] = useState<{ task?: Task; date?: string } | null>(null)

  const range = useMemo(() => {
    if (view === 'agenda') {
      const from = new Date()
      return { start: from, end: addDays(from, AGENDA_DAYS) }
    }
    if (view === 'week') {
      const start = mondayOf(anchor)
      return { start, end: addDays(start, 6) }
    }
    const start = mondayOf(new Date(anchor.getFullYear(), anchor.getMonth(), 1))
    return { start, end: addDays(start, 41) }
  }, [view, anchor])

  const calendar = useCalendar(isoDay(range.start), isoDay(range.end), {
    country: scope === 'country' ? preferences.country : undefined,
    university_id: university || undefined,
    category: category || undefined,
  })
  const tasks = useTasks()
  const programmes = useProgrammes()
  const universities = useMemo(() => {
    const seen = new Map<string, string>()
    for (const p of programmes.data?.programmes ?? []) seen.set(p.university.id, p.university.name)
    return [...seen].sort((a, b) => a[1].localeCompare(b[1]))
  }, [programmes.data])

  const step = (direction: 1 | -1) =>
    setAnchor((a) => (view === 'week' ? addDays(a, 7 * direction) : new Date(a.getFullYear(), a.getMonth() + direction, 1)))
  const title = view === 'week'
    ? `${new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(range.start)} – ${new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(range.end)}`
    : view === 'agenda' ? 'Next 90 days' : monthName(anchor)
  const openTasks = (tasks.data ?? []).filter((t) => !t.done).length
  const taskList = tasks.data ?? []
  const items = calendar.data ?? []

  return (
    <div className="space-y-6">
      <PageHead
        eyebrow="Dates, tasks and reminders."
        title="Calendar"
        note={`${openTasks} open ${openTasks === 1 ? 'task' : 'tasks'} · times in ${deviceZone()}`}
      >
        {!wide && <CountryToggle />}
        <div role="radiogroup" aria-label="View" className="flex gap-0.5 rounded-lg border border-border bg-surface-muted p-0.5">
          {VIEWS.map((v) => (
            <button
              key={v.value}
              type="button"
              role="radio"
              aria-checked={view === v.value}
              onClick={() => setView(v.value)}
              className={`min-h-8 rounded-md px-3 text-[13px] font-medium ${view === v.value ? 'bg-surface text-text shadow-card' : 'text-text-muted'}`}
            >
              {v.label}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => setSheet({})} className={headButton('dark')}>
          <Plus aria-hidden className="size-4" /> Add task
        </button>
      </PageHead>

      <div className="flex flex-wrap items-center gap-3">
        {view !== 'agenda' && (
          <div className="flex items-center gap-1">
            <button type="button" aria-label="Previous" onClick={() => step(-1)} className="flex size-9 items-center justify-center rounded-lg border border-border-strong bg-surface"><ChevronLeft aria-hidden className="size-4" /></button>
            <button type="button" onClick={() => setAnchor(new Date())} className="min-h-9 rounded-lg border border-border-strong bg-surface px-3 text-[13px] font-medium">Today</button>
            <button type="button" aria-label="Next" onClick={() => step(1)} className="flex size-9 items-center justify-center rounded-lg border border-border-strong bg-surface"><ChevronRight aria-hidden className="size-4" /></button>
          </div>
        )}
        <h2 className="font-serif text-lg font-medium">{title}</h2>
        <div className="ml-auto flex flex-wrap gap-2">
          <select aria-label="Country" value={scope} onChange={(e) => setScope(e.target.value as 'country' | 'all')} className={`${controlClass} min-h-9 w-auto! text-[13px]`}>
            <option value="country">{countryName(preferences.country)} only</option>
            <option value="all">Both countries</option>
          </select>
          <select aria-label="University" value={university} onChange={(e) => setUniversity(e.target.value)} className={`${controlClass} min-h-9 w-auto! text-[13px]`}>
            <option value="">All universities</option>
            {universities.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
          <select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value as Category | '')} className={`${controlClass} min-h-9 w-auto! text-[13px]`}>
            <option value="">All categories</option>
            {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </div>
      </div>

      {calendar.error ? (
        <ErrorState error={calendar.error} onRetry={() => void calendar.refetch()} />
      ) : !calendar.data ? (
        <Loading />
      ) : view === 'agenda' ? (
        <Agenda items={items} tasks={taskList} open={(task) => setSheet({ task })} />
      ) : view === 'week' ? (
        <Week anchor={anchor} items={items} tasks={taskList} open={(task) => setSheet({ task })} />
      ) : (
        <Month anchor={anchor} items={items} tasks={taskList} open={(task) => setSheet({ task })} add={(date) => setSheet({ date })} />
      )}

      {sheet && (
        <TaskSheet
          key={sheet.task?.id ?? sheet.date ?? 'new'}
          task={sheet.task}
          defaults={sheet.date ? { due_date: sheet.date } : undefined}
          onClose={() => setSheet(null)}
        />
      )}
    </div>
  )
}
