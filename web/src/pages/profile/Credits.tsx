// German credit matching, the user's side: how credits become ECTS and what each course teaches.
// Entered once here and used by every German programme.
import { Layers, Pencil, Plus } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate } from 'react-router'
import { RemoveButton, Select } from '../../components/form'
import { PageHead, Pill } from '../../components/layout'
import { Button, ErrorState, Field, Loading, Notice } from '../../components/ui'
import { api, call } from '../../lib/api'
import { useCreditChange, useCredits, type Course, type Overview } from '../../lib/credits'
import { useAccount } from '../../lib/me'
import { asInput } from '../../lib/profile'
import { CreditGuide } from '../universities/detail/creditGuide'
import { conversionHelp, courseHelp, Help } from '../universities/detail/creditHelp'
import { Equation, Fraction } from '../universities/detail/formula'
import { Block, empty } from '../universities/detail/shared'

const KINDS = [
  ['theory', 'Theory'], ['lab', 'Lab'], ['project', 'Project'], ['thesis', 'Thesis'], ['non_academic', 'General'],
] as const
const STATUSES = [['completed', 'Completed'], ['in_progress', 'Running'], ['failed', 'Failed']] as const
const LEVELS = [['standard', 'Standard'], ['introductory', 'Intro']] as const

const blank = (v: unknown) => (v === null || v === undefined ? '' : String(v))
const orNull = (v: string) => (v.trim() === '' ? null : v.trim())

function Settings({ data }: { data: Overview }) {
  const s = data.settings
  const [draft, setDraft] = useState({
    total_credits: s.total_credits == null ? '' : String(Number(s.total_credits)), target_ects: blank(s.target_ects), method: s.method as string,
    weeks: blank(s.weeks), multiplier: blank(s.multiplier), hours_per_ects: blank(s.hours_per_ects),
    honours: s.honours as string, total_courses: blank(s.total_courses),
  })
  const field = (key: keyof typeof draft) => ({
    value: draft[key],
    onChange: (e: { target: { value: string } }) => setDraft((d) => ({ ...d, [key]: e.target.value })),
  })
  const save = useCreditChange(() =>
    call(api.PUT('/api/credits/settings', {
      body: asInput({ ...draft, total_credits: orNull(draft.total_credits), total_courses: orNull(draft.total_courses), target_ects: orNull(draft.target_ects) }),
    })),
  )
  const small = 'min-h-9 w-full rounded-lg border border-border-strong bg-surface px-2 text-[13px]'
  const cell = (label: string, width: string, control: ReactNode) => (
    <label className={`block min-w-0 space-y-1 text-xs text-text-muted ${width}`}>
      {label}
      {control}
    </label>
  )
  const number = (key: keyof typeof draft, extra: object) => (
    <input type="number" className={`${small} text-text`} {...extra} {...field(key)} />
  )
  return (
    <Block title="How your credits become ECTS" help={<Help title="How your credits become ECTS">{conversionHelp}</Help>}>
      <form className="flex flex-wrap items-end gap-3" onSubmit={(e: FormEvent) => { e.preventDefault(); save.mutate(undefined) }}>
        {cell('Method', 'w-full sm:w-64', (
          <select className={`${small} text-text`} {...field('method')}>
            <option value="proportional">Proportional to credits</option>
            <option value="contact_hours">From weekly contact hours</option>
            <option value="course_count">Equal share per course</option>
          </select>
        ))}
        {draft.method === 'proportional' && cell('Credits needed to graduate', 'w-44', number('total_credits', { step: 'any', min: '1' }))}
        {draft.method === 'course_count' && cell('Graded courses in your degree', 'w-44', number('total_courses', { min: '1', max: '200' }))}
        {draft.method === 'contact_hours' && (
          <>
            {cell('Weeks a semester', 'w-32', number('weeks', { min: '1', max: '30', required: true }))}
            {cell('Self-study multiplier', 'w-36', number('multiplier', { step: '0.1', min: '1', max: '5', required: true }))}
            {cell('Hours in 1 ECTS', 'w-32', number('hours_per_ects', { step: '0.5', min: '20', max: '40', required: true }))}
          </>
        )}
        {cell('Degree in ECTS (optional)', 'w-44', number('target_ects', {
          min: '60', max: '360',
          placeholder: s.target_ects == null ? `${data.degree_ects} (automatic)` : 'Automatic',
        }))}
        {draft.method === 'proportional' && cell('Extra credits (honours, minor)', 'w-52', (
          <select className={`${small} text-text`} {...field('honours')}>
            <option value="base">Divide by graduation credits</option>
            <option value="earned">Divide by all you earned</option>
          </select>
        ))}
        <Button type="submit" busy={save.isPending} className="!min-h-9">Save</Button>
        {save.isSuccess && <Notice tone="success">Saved.</Notice>}
        {save.error && <Notice tone="danger">{save.error.message}</Notice>}
      </form>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border-2 border-accent/40 px-4 py-3">
        <p className="text-sm">
          {data.formula ? (
            <Equation name={data.formula.label}>
              <Fraction top={data.formula.top} bottom={data.formula.bottom} />
              <span>=</span>
              <b className="text-base text-accent">{data.formula.result}</b>
            </Equation>
          ) : data.conversion}
        </p>
        <p className="text-xs text-text-muted">
          {s.target_ects == null ? `${data.degree_ects} ECTS comes from ${data.degree_ects_from}.` : 'The degree total is your own figure.'}
        </p>
      </div>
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

function UnitEditor({ course, data, done }: { course: Course; data: Overview; done: () => void }) {
  const [rows, setRows] = useState(() => course.units.map((u) => ({ title: u.title, hours: String(Number(u.hours)), topics: u.topics ?? [] })))
  const save = useCreditChange(() =>
    call(api.PATCH('/api/credits/courses/{course_id}', {
      params: { path: { course_id: course.course_id } },
      body: asInput({ units: rows }),
    })),
  )
  const change = (i: number, patch: Partial<(typeof rows)[number]>) => setRows((all) => all.map((r, j) => (j === i ? { ...r, ...patch } : r)))
  const label = (key: string) => data.topics.find((t) => t.key === key)?.label ?? key
  return (
    <form className="w-full space-y-3 rounded-xl border border-border-strong bg-background p-3" onSubmit={(e: FormEvent) => { e.preventDefault(); save.mutate(undefined, { onSuccess: done }) }}>
      <p className="text-xs text-text-muted">Each topic gets its units' share of the hours.</p>
      {rows.map((row, i) => (
        <div key={i} className="space-y-1">
          <div className="flex items-end gap-2">
            <div className="min-w-0 flex-1"><Field label={`Unit ${i + 1}`} required maxLength={2000} value={row.title} onChange={(e) => change(i, { title: e.target.value })} /></div>
            <div className="w-20"><Field label="Hours" required type="number" step="any" min="0.5" max="200" value={row.hours} onChange={(e) => change(i, { hours: e.target.value })} /></div>
            <RemoveButton label={`Remove unit ${i + 1}`} onClick={() => setRows((all) => all.filter((_, j) => j !== i))} />
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {row.topics.map((t) => (
              <button key={t} type="button" title="Remove this topic" onClick={() => change(i, { topics: row.topics.filter((x) => x !== t) })}>
                <Pill tone="accent">{label(t)} ×</Pill>
              </button>
            ))}
            <select
              aria-label={`Add a topic to unit ${i + 1}`}
              value=""
              onChange={(e) => e.target.value && change(i, { topics: [...row.topics, e.target.value] })}
              className="min-h-8 rounded-lg border border-border-strong bg-surface px-2 text-xs"
            >
              <option value="">Add topic…</option>
              {data.topics.filter((t) => !row.topics.includes(t.key)).map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
            </select>
          </div>
        </div>
      ))}
      <button type="button" className="inline-flex min-h-10 items-center gap-2 text-[13px] font-medium text-accent" onClick={() => setRows((all) => [...all, { title: '', hours: '', topics: [] }])}>
        <Plus aria-hidden className="size-4" /> Add a unit
      </button>
      {save.error && <Notice tone="danger">{save.error.message}</Notice>}
      <div className="flex gap-2">
        <Button type="submit" busy={save.isPending} disabled={rows.length === 0}>Confirm units</Button>
        <Button variant="secondary" onClick={done}>Cancel</Button>
      </div>
    </form>
  )
}

// Course, topics, three choices, (weekly hours,) two optional figures and the result.
const COLUMNS = '@4xl:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_6.5rem_6.5rem_6.5rem_5.5rem_5.5rem_3rem]'
const HOUR_COLUMNS = '@4xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_6.5rem_6.5rem_6.5rem_4.5rem_5.5rem_5.5rem_3rem]'

/** A control with its name above it on narrow screens; on wide ones the column heading names it. */
function Cell({ name, children }: { name: string; children: ReactNode }) {
  return (
    <label className="block min-w-0 space-y-0.5">
      <span className="block text-[11px] text-text-muted @4xl:sr-only">{name}</span>
      {children}
    </label>
  )
}

function Headings({ hours }: { hours: boolean }) {
  const optional = <span className="block font-normal">optional</span>
  return (
    <div aria-hidden className={`hidden items-end gap-2 border-b border-border pb-1 text-xs font-medium text-text-muted @4xl:grid ${hours ? HOUR_COLUMNS : COLUMNS}`}>
      <span>Course</span>
      <span>Topic it counts towards</span>
      <span>Kind</span>
      <span>Status</span>
      <span>Level</span>
      {hours && <span>Hours a week</span>}
      <span>Official ECTS{optional}</span>
      <span>Repeated %{optional}</span>
      <span className="text-right">ECTS</span>
    </div>
  )
}

function CourseRow({ course, data }: { course: Course; data: Overview }) {
  const [editing, setEditing] = useState<'topics' | 'units' | null>(null)
  const save = useCreditChange((body: Record<string, unknown>) =>
    call(api.PATCH('/api/credits/courses/{course_id}', { params: { path: { course_id: course.course_id } }, body: asInput(body) })),
  )
  const label = (key: string) => data.topics.find((t) => t.key === key)?.label ?? key
  const shown = course.topics ?? course.suggested
  const name = [course.code, course.name].filter(Boolean).join(' · ') || 'Unnamed subject'
  const hours = data.settings.method === 'contact_hours'
  const control = 'min-h-8 w-full min-w-0 rounded-lg border border-border-strong bg-surface px-1.5 text-xs'
  const number = (key: 'weekly_hours' | 'ects_override' | 'repeat_percent', title: string) => (
    <input
      key={`${key}-${course[key]}`}
      aria-label={`${title} of ${name}`}
      placeholder="—"
      type="number"
      step="any"
      min="0"
      max={key === 'repeat_percent' ? '100' : '60'}
      defaultValue={blank(course[key])}
      onBlur={(e) => e.target.value !== blank(course[key]) && save.mutate({ [key]: orNull(e.target.value) })}
      className={control}
    />
  )
  const select = (key: 'kind' | 'status' | 'level', title: string, options: readonly (readonly [string, string])[]) => (
    <select aria-label={`${title} of ${name}`} value={course[key]} onChange={(e) => save.mutate({ [key]: e.target.value })} className={control}>
      {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
    </select>
  )
  const icon = 'inline-flex size-7 items-center justify-center rounded-md text-accent'
  return (
    <li className="py-1.5">
      <div className={`grid grid-cols-3 items-center gap-2 ${hours ? HOUR_COLUMNS : COLUMNS}`}>
        <div className="col-span-3 min-w-0 @4xl:col-span-1">
          <p className="text-[13px] font-medium break-words">{name}</p>
          <p className="text-[11px] text-text-muted">
            {course.credits === null ? 'No credits' : `${Number(course.credits)} credits`}
            {course.has_syllabus ? '' : ' · no syllabus'}
            {course.repeats && <span className="text-warning"> · {Number(course.repeats.percent)}% repeats {course.repeats.of ?? 'another course'}</span>}
          </p>
        </div>
        <div className="col-span-3 flex min-w-0 flex-wrap items-center gap-1 text-xs @4xl:col-span-1">
          {shown.length ? (
            shown.map((t) => (
              <Pill key={t.topic} tone={course.topics ? 'accent' : 'neutral'}>
                {label(t.topic)}{shown.length > 1 || Number(t.share) < 1 ? ` ${Math.round(Number(t.share) * 100)}%` : ''}
              </Pill>
            ))
          ) : (
            <span className="text-text-muted">{course.topics ? 'No topic' : 'Choose a topic'}</span>
          )}
          {!course.topics && shown.length > 0 && (
            <button
              type="button" title={`Suggested from ${course.suggested_from}`}
              className="min-h-7 rounded-md border border-accent px-2 font-medium text-accent"
              onClick={() => save.mutate({ topics: course.suggested })}
            >
              Confirm
            </button>
          )}
          <button type="button" aria-label={`Edit topics of ${name}`} title="Edit topics" className={icon} onClick={() => setEditing(editing === 'topics' ? null : 'topics')}>
            <Pencil aria-hidden className="size-3.5" />
          </button>
          <button
            type="button" aria-label={`Units of ${name}`} title={course.units.length ? `Syllabus units (${course.units.length})` : 'Add syllabus units'}
            className={icon} onClick={() => setEditing(editing === 'units' ? null : 'units')}
          >
            <Layers aria-hidden className="size-3.5" />
          </button>
        </div>
        <Cell name="Kind">{select('kind', 'Kind', KINDS)}</Cell>
        <Cell name="Status">{select('status', 'Status', STATUSES)}</Cell>
        <Cell name="Level">{select('level', 'Level', LEVELS)}</Cell>
        {hours && <Cell name="Hours a week">{number('weekly_hours', 'Hours a week')}</Cell>}
        <Cell name="Official ECTS (optional)">{number('ects_override', 'Official ECTS')}</Cell>
        <Cell name="Repeated % (optional)">{number('repeat_percent', 'Repeated %')}</Cell>
        <span className="text-right text-[13px] font-semibold tabular-nums">
          <span className="block text-[11px] font-normal text-text-muted @4xl:sr-only">ECTS</span>
          {course.ects === null ? '—' : Number(course.ects)}
        </span>
      </div>
      {editing && (
        <div className="pt-2">
          {editing === 'topics'
            ? <TopicEditor course={course} data={data} done={() => setEditing(null)} />
            : <UnitEditor course={course} data={data} done={() => setEditing(null)} />}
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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px]">
          {waiting
            ? `Next: check the topic of ${waiting} ${waiting === 1 ? 'course' : 'courses'} below. Until you confirm it, a course counts towards nothing.`
            : 'All courses are checked. Open a programme and choose Credit match to see where you stand.'}
        </p>
        <CreditGuide />
      </div>
      {data.notes.map((n) => <Notice key={n} tone="danger">{n}</Notice>)}
      <Settings data={data} />
      <Block
        title="Your courses"
        help={<Help title="Your courses">{courseHelp}</Help>}
        aside={(
          <span className="inline-flex flex-wrap items-center gap-2">
            <Pill tone="accent">Confirmed, counts</Pill>
            <Pill>Suggestion, check it</Pill>
            {data.courses.some((c) => !c.topics && c.suggested.length) && (
              <Button variant="secondary" className="!min-h-8 !text-xs" busy={confirmAll.isPending} onClick={() => window.confirm('Accept every suggestion without checking each one?') && confirmAll.mutate(undefined)}>
                Confirm all suggestions
              </Button>
            )}
          </span>
        )}
      >
        {confirmAll.error && <Notice tone="danger">{confirmAll.error.message}</Notice>}
        {data.courses.length === 0 && empty('Add your semester courses on the B.Tech tab first.')}
        <div className="@container space-y-2">
          {data.courses.length > 0 && <Headings hours={data.settings.method === 'contact_hours'} />}
          {semesters.map((n) => (
            <div key={n}>
              <h3 className="pt-1 text-xs font-medium text-text-muted">Semester {n}</h3>
              <ul className="divide-y divide-border">
                {data.courses.filter((c) => c.semester === n).map((c) => <CourseRow key={c.course_id} course={c} data={data} />)}
              </ul>
            </div>
          ))}
        </div>
      </Block>
    </div>
  )
}

export function CreditsPage() {
  return useAccount().preferences.country === 'de' ? <Content /> : <Navigate to="/profile" replace />
}
