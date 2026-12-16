// German credit matching, the user's side: how credits become ECTS and what each course teaches.
// Entered once here and used by every German programme.
import { Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router'
import { RemoveButton, Select } from '../../components/form'
import { PageHead, Pill } from '../../components/layout'
import { Button, ErrorState, Field, Loading, Notice } from '../../components/ui'
import { api, call } from '../../lib/api'
import { useCreditChange, useCredits, type Course, type Overview } from '../../lib/credits'
import { useAccount } from '../../lib/me'
import { asInput } from '../../lib/profile'
import { Block, empty } from '../universities/detail/shared'

const KINDS = [
  ['theory', 'Theory'], ['lab', 'Lab'], ['project', 'Project'], ['thesis', 'Thesis or internship'], ['non_academic', 'Non-academic'],
] as const
const STATUSES = [['completed', 'Completed'], ['in_progress', 'Running'], ['failed', 'Failed']] as const

const blank = (v: unknown) => (v === null || v === undefined ? '' : String(v))
const orNull = (v: string) => (v.trim() === '' ? null : v.trim())

function Settings({ data }: { data: Overview }) {
  const s = data.settings
  const [draft, setDraft] = useState({
    total_credits: blank(s.total_credits), target_ects: blank(s.target_ects), method: s.method as string,
    weeks: blank(s.weeks), multiplier: blank(s.multiplier), hours_per_ects: blank(s.hours_per_ects),
    honours: s.honours as string, total_courses: blank(s.total_courses),
  })
  const field = (key: keyof typeof draft) => ({
    value: draft[key],
    onChange: (e: { target: { value: string } }) => setDraft((d) => ({ ...d, [key]: e.target.value })),
  })
  const save = useCreditChange(() =>
    call(api.PUT('/api/credits/settings', {
      body: asInput({ ...draft, total_credits: orNull(draft.total_credits), total_courses: orNull(draft.total_courses) }),
    })),
  )
  return (
    <Block title="How your credits become ECTS" intro="A programme can override the method or the degree total on its own page.">
      <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" onSubmit={(e: FormEvent) => { e.preventDefault(); save.mutate(undefined) }}>
        <Select label="Method" {...field('method')}>
          <option value="proportional">Proportional to your degree's credits</option>
          <option value="contact_hours">From weekly contact hours</option>
          <option value="course_count">Equal share per course</option>
        </Select>
        <Field label="Credits needed to graduate" type="number" step="any" min="1" {...field('total_credits')} />
        <Field label="Your degree in ECTS" type="number" min="60" max="360" required hint="Usually 180 for 3 years, 240 for 4" {...field('target_ects')} />
        {draft.method === 'proportional' && (
          <Select label="With honours or minor credits, divide by" {...field('honours')}>
            <option value="base">The credits needed to graduate</option>
            <option value="earned">All credits you earned</option>
          </Select>
        )}
        {draft.method === 'contact_hours' && (
          <>
            <Field label="Weeks in a semester" type="number" min="1" max="30" required {...field('weeks')} />
            <Field label="Self-study multiplier" type="number" step="0.1" min="1" max="5" required {...field('multiplier')} />
            <Field label="Hours in 1 ECTS" type="number" step="0.5" min="20" max="40" required {...field('hours_per_ects')} />
          </>
        )}
        {draft.method === 'course_count' && <Field label="Graded courses in your degree" type="number" min="1" max="200" {...field('total_courses')} />}
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2 lg:col-span-3">
          <Button type="submit" busy={save.isPending}>Save</Button>
          {save.isSuccess && <Notice tone="success">Saved.</Notice>}
        </div>
        {save.error && <Notice tone="danger">{save.error.message}</Notice>}
      </form>
    </Block>
  )
}

function TopicEditor({ course, data, done }: { course: Course; data: Overview; done: () => void }) {
  const [rows, setRows] = useState(() =>
    (course.topics ?? course.suggested).map((t) => ({ topic: t.topic, percent: String(Math.round(Number(t.share) * 10000) / 100) })),
  )
  const save = useCreditChange(() =>
    call(api.PATCH('/api/credits/courses/{course_id}', {
      params: { path: { course_id: course.course_id } },
      body: asInput({ topics: rows.filter((r) => r.topic && Number(r.percent) > 0).map((r) => ({ topic: r.topic, share: (Number(r.percent) / 100).toFixed(4) })) }),
    })),
  )
  const total = rows.reduce((sum, r) => sum + (Number(r.percent) || 0), 0)
  const change = (i: number, patch: Partial<(typeof rows)[number]>) => setRows((all) => all.map((r, j) => (j === i ? { ...r, ...patch } : r)))
  return (
    <div className="w-full space-y-3 rounded-xl border border-border-strong bg-background p-3">
      {rows.map((row, i) => (
        <div key={i} className="flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <Select label="Topic" value={row.topic} onChange={(e) => change(i, { topic: e.target.value })}>
              <option value="">Choose…</option>
              {data.topics.map((t) => (
                <option key={t.key} value={t.key} disabled={rows.some((r, j) => j !== i && r.topic === t.key)}>{t.label}</option>
              ))}
            </Select>
          </div>
          <div className="w-24"><Field label="Share %" type="number" step="any" min="0" max="100" value={row.percent} onChange={(e) => change(i, { percent: e.target.value })} /></div>
          <RemoveButton label="Remove topic" onClick={() => setRows((all) => all.filter((_, j) => j !== i))} />
        </div>
      ))}
      <button type="button" className="inline-flex min-h-10 items-center gap-2 text-[13px] font-medium text-accent" onClick={() => setRows((all) => [...all, { topic: '', percent: String(Math.max(0, Math.round(100 - total))) }])}>
        <Plus aria-hidden className="size-4" /> Add a topic
      </button>
      {total > 100.01 && <Notice tone="danger">The shares add up to more than 100%.</Notice>}
      {save.error && <Notice tone="danger">{save.error.message}</Notice>}
      <div className="flex gap-2">
        <Button busy={save.isPending} disabled={total > 100.01} onClick={() => save.mutate(undefined, { onSuccess: done })}>Confirm topics</Button>
        <Button variant="secondary" onClick={done}>Cancel</Button>
      </div>
    </div>
  )
}

function CourseRow({ course, data }: { course: Course; data: Overview }) {
  const [editing, setEditing] = useState(false)
  const save = useCreditChange((body: Record<string, unknown>) =>
    call(api.PATCH('/api/credits/courses/{course_id}', { params: { path: { course_id: course.course_id } }, body: asInput(body) })),
  )
  const label = (key: string) => data.topics.find((t) => t.key === key)?.label ?? key
  const shown = course.topics ?? course.suggested
  const name = [course.code, course.name].filter(Boolean).join(' · ') || 'Unnamed subject'
  const number = (key: 'weekly_hours' | 'ects_override', title: string) => (
    <input
      key={`${key}-${course[key]}`}
      aria-label={`${title} of ${name}`}
      placeholder={title}
      type="number"
      step="any"
      min="0"
      max="60"
      defaultValue={blank(course[key])}
      onBlur={(e) => e.target.value !== blank(course[key]) && save.mutate({ [key]: orNull(e.target.value) })}
      className="min-h-9 w-28 rounded-lg border border-border-strong bg-surface px-2 text-[13px]"
    />
  )
  const select = (key: 'kind' | 'status', options: readonly (readonly [string, string])[]) => (
    <select
      aria-label={`${key === 'kind' ? 'Kind' : 'Status'} of ${name}`}
      value={course[key]}
      onChange={(e) => save.mutate({ [key]: e.target.value })}
      className="min-h-9 rounded-lg border border-border-strong bg-surface px-2 text-[13px]"
    >
      {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
    </select>
  )
  return (
    <li className="space-y-2 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1 basis-56">
          <p className="text-[13px] font-medium">{name}</p>
          <p className="text-xs text-text-muted">
            {course.credits === null ? 'No credits' : `${Number(course.credits)} credits`}
            {course.has_syllabus ? '' : ' · no syllabus'}
          </p>
        </div>
        {select('kind', KINDS)}
        {select('status', STATUSES)}
        {data.settings.method === 'contact_hours' && number('weekly_hours', 'Hours/week')}
        {number('ects_override', 'Official ECTS')}
        <span className="w-20 text-right text-sm font-semibold tabular-nums">{course.ects === null ? '—' : `${Number(course.ects)} ECTS`}</span>
      </div>
      {editing ? (
        <TopicEditor course={course} data={data} done={() => setEditing(false)} />
      ) : (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {shown.length ? (
            shown.map((t) => (
              <Pill key={t.topic} tone={course.topics ? 'accent' : 'neutral'}>{label(t.topic)} {Math.round(Number(t.share) * 100)}%</Pill>
            ))
          ) : (
            <span className="text-text-muted">{course.topics ? 'Counts towards no topic' : 'No topic suggested'}</span>
          )}
          {!course.topics && shown.length > 0 && (
            <>
              <span className="text-text-muted">Suggested from {course.suggested_from}</span>
              <button type="button" className="min-h-8 font-medium text-accent" onClick={() => save.mutate({ topics: course.suggested })}>Confirm</button>
            </>
          )}
          <button type="button" className="min-h-8 font-medium text-accent" onClick={() => setEditing(true)}>Edit topics</button>
        </div>
      )}
      {save.error && <Notice tone="danger">{save.error.message}</Notice>}
    </li>
  )
}

function Content() {
  const query = useCredits()
  const confirmAll = useCreditChange(() => call(api.POST('/api/credits/confirm-suggestions')))
  if (query.error) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />
  if (!query.data) return <Loading />
  const data = query.data
  const waiting = data.courses.filter((c) => !c.topics).length
  const semesters = [...new Set(data.courses.map((c) => c.semester))]
  return (
    <div className="space-y-6">
      <PageHead
        eyebrow={<Link to="/profile" className="text-accent">← My Profile</Link>}
        title="ECTS and course topics"
        note={`${Number(data.completed_ects)} ECTS completed, ${Number(data.in_progress_ects)} running. ${waiting} ${waiting === 1 ? 'course has' : 'courses have'} no confirmed topics.`}
      />
      {data.notes.map((n) => <Notice key={n} tone="danger">{n}</Notice>)}
      <Settings data={data} />
      <Block title="Your courses" intro="Only confirmed topics count towards a programme's subject areas. Check each suggestion against your syllabus.">
        {data.courses.some((c) => !c.topics && c.suggested.length) && (
          <Button variant="secondary" busy={confirmAll.isPending} onClick={() => window.confirm('Accept every suggestion without checking each one?') && confirmAll.mutate(undefined)}>
            Confirm all suggestions
          </Button>
        )}
        {confirmAll.error && <Notice tone="danger">{confirmAll.error.message}</Notice>}
        {data.courses.length === 0 && empty('Add your semester courses on the B.Tech tab first.')}
        {semesters.map((n) => (
          <div key={n}>
            <h3 className="pt-2 text-xs font-medium text-text-muted">Semester {n}</h3>
            <ul className="divide-y divide-border">
              {data.courses.filter((c) => c.semester === n).map((c) => <CourseRow key={c.course_id} course={c} data={data} />)}
            </ul>
          </div>
        ))}
      </Block>
    </div>
  )
}

export function CreditsPage() {
  return useAccount().preferences.country === 'de' ? <Content /> : <Navigate to="/profile" replace />
}
