// The programme's side of German credit matching: its rules, typed by the user, and how the
// user's courses measure up. The server does all the matching.
import { headButton } from '../../../components/layout'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CircleAlert, Download, Plus, Printer } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router'
import { Checkbox, RemoveButton, Select, TextArea } from '../../../components/form'
import { Pill } from '../../../components/layout'
import { Button, ErrorState, Field, Loading, Notice, UrlField } from '../../../components/ui'
import { api, call } from '../../../lib/api'
import { useMatch, type Match, type Rules } from '../../../lib/credits'
import { asInput } from '../../../lib/profile'
import { useRefreshAll } from '../../../lib/refresh'
import { OUTCOMES } from './CreditStatus'
import { Block, empty, type Detail } from './shared'
import { CreditGuide, MEANINGS } from './creditGuide'
import { Help, rulesHelp } from './creditHelp'
import { formatDay } from '../../../lib/planner'
import { SubTabs, useSub } from './shared'

const VERDICTS = { pass: 'Passes outright', second_stage: 'Second stage', fail: 'Below the line', unknown: 'Cannot tell' }

const blank = (v: unknown) => (v === null || v === undefined ? '' : String(v))
const orNull = (v: string) => (v.trim() === '' ? null : v.trim())

const FORM_HEAD = ['Area', 'Minimum ECTS', 'Code', 'Course', 'Semester', 'Grade', 'Home credits', 'Hours per week', 'ECTS', 'Contents', 'Status']

/** One row per course in each area, with what application forms usually ask for. */
function formRows(match: Match) {
  const number = (v: string | null | undefined) => (v === null || v === undefined ? '' : String(Number(v)))
  return match.areas.flatMap((a) => {
    const area = [a.name, number(a.min_ects)]
    const rows = a.courses.map((c) => [
      ...area, c.code ?? '', c.name ?? c.label, c.semester ? String(c.semester) : '', c.grade ?? '', number(c.credits),
      number(c.weekly_hours), number(c.ects), c.keywords ?? '', c.in_progress ? 'Running' : 'Completed',
    ])
    if (Number(a.missing) > 0) rows.push([...area, '', 'Missing', '', '', '', '', number(a.missing), '', ''])
    return rows
  })
}

function csv(match: Match, name: string) {
  const cell = (v: unknown) => `"${String(v).replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`
  const rows = [FORM_HEAD, ...formRows(match)]
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob(['\uFEFF' + rows.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' }))
  link.download = `credit-match-${name.replace(/[^A-Za-z0-9]+/g, '-')}.csv`
  link.click()
  URL.revokeObjectURL(link.href)
}

/** Only on paper: the browser's "Save as PDF" turns it into the file to attach. */
function PrintSheet({ match, name }: { match: Match; name: string }) {
  return createPortal(
    <div className="print-sheet">
      <h1>Course-to-area form: {name}</h1>
      <p>Degree counted as {match.degree_ects} ECTS. ECTS figures are the applicant's own conversion.</p>
      <table>
        <thead>
          <tr>{FORM_HEAD.map((h) => <th key={h}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {formRows(match).map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j}>{v}</td>)}</tr>)}
        </tbody>
      </table>
    </div>,
    document.body,
  )
}

function Result({ match, name }: { match: Match; name: string }) {
  const [label, tone] = OUTCOMES[match.outcome]
  const next = MEANINGS.find((m) => m[0] === match.outcome)?.[2]
  const checked = match.rules.checked_on
  const sixMonthsAgo = new Date()
  sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6)
  const stale = checked && new Date(checked) < sixMonthsAgo
  const warnings = [...(stale ? [`Rules were checked more than six months ago (${formatDay(checked)}).`] : []), ...match.notes]
  return (
    <div className="space-y-8">
      <p className="text-compact text-text-muted">An estimate to prepare your application. The admissions committee makes its own assessment.</p>
      <section className="grid gap-8 rounded-2xl border border-border bg-surface p-6 lg:grid-cols-[minmax(0,1fr)_16rem]">
        <div className="space-y-3">
          <Pill tone={tone}>{label}</Pill>
          <h2 className="font-serif text-3xl font-medium leading-snug">{match.message}</h2>
          {next && <p className="text-compact"><b>Next:</b> {next}</p>}
        </div>
        <dl className="space-y-3 text-right text-compact">
          <div><dt className="text-text-muted">Degree counted as</dt><dd className="text-base font-medium tabular-nums">{match.degree_ects} ECTS</dd></div>
          {match.german_grade !== null && <div><dt className="text-text-muted">German grade</dt><dd className="text-base font-medium tabular-nums">{Number(match.german_grade)}</dd></div>}
          {match.unreviewed.length > 0 && (
            <div>
              <dt className="text-text-muted">Need topics</dt>
              <dd><Link to="/profile/credits" className="text-base font-medium text-accent">{match.unreviewed.length} {match.unreviewed.length === 1 ? 'course' : 'courses'} →</Link></dd>
            </div>
          )}
        </dl>
      </section>
      {warnings.length > 0 && (
        <ul className="space-y-2">
          {warnings.map((w) => (
            <li key={w} className="flex items-center gap-2 text-compact"><CircleAlert aria-hidden className="size-4 shrink-0 text-warning" />{w}</li>
          ))}
        </ul>
      )}
      <section className="space-y-3 border-t border-border pt-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-serif text-2xl font-semibold">By subject area</h2>
            <p className="text-compact text-text-muted">Extra ECTS in one subject never fill a gap in another.</p>
          </div>
          <span className="flex gap-2">
            <button type="button" className={headButton('outline')} onClick={() => csv(match, name)}><Download aria-hidden className="size-4" /> Spreadsheet</button>
            <button type="button" className={headButton('outline')} onClick={() => window.print()}><Printer aria-hidden className="size-4" /> Print or PDF</button>
          </span>
        </div>
        <ul className="divide-y divide-border border-t border-border">
          {match.areas.map((a, i) => {
            const min = Number(a.min_ects)
            const done = Number(a.completed)
            const running = Number(a.in_progress)
            const missing = Number(a.missing)
            const part = (v: number) => `${min ? Math.min(100, (v / min) * 100) : 100}%`
            return (
              <li key={i}>
                <details className="group py-4">
                  <summary className="grid cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-2 sm:grid-cols-[minmax(0,1fr)_16rem_9rem] [&::-webkit-details-marker]:hidden">
                    <span>
                      <span className="block text-sm font-medium">{a.name}</span>
                      <span className="block text-xs text-text-muted tabular-nums">{done}{running ? ` + ${running} running` : ''} of {min} ECTS</span>
                    </span>
                    <span aria-hidden className="col-span-2 row-start-2 flex h-1.5 overflow-hidden rounded-full bg-border sm:col-span-1 sm:row-start-auto">
                      <span className="bg-success" style={{ width: part(done) }} />
                      <span className="bg-warning" style={{ width: part(Math.min(running, Math.max(0, min - done))) }} />
                    </span>
                    <span className="col-start-2 row-start-1 justify-self-end sm:col-start-auto sm:row-start-auto sm:justify-self-start">{missing > 0 ? <Pill tone="danger">{missing} ECTS short</Pill> : done < min ? <Pill tone="warning">Met if you pass</Pill> : <Pill tone="success">Met</Pill>}</span>
                  </summary>
                  <div className="space-y-2 pt-3">
                    {(a.modules ?? []).map((m, j) => (
                      <div key={j} className="rounded-lg bg-surface-muted p-2 text-xs">
                        <p className="flex flex-wrap justify-between gap-2">
                          <span className="font-medium">{m.name} · {Number(m.ects)} ECTS</span>
                          <span className={m.met ? 'text-success' : 'text-danger'}>{m.met ? (m.if_passed ? 'Met if you pass' : 'Met') : `${Number(m.missing)} short`} · {m.coverage}% of topics</span>
                        </p>
                        {m.absent.length > 0 && <p className="text-text-muted">Not found: {m.absent.join(', ')}</p>}
                        {m.courses.length > 0 && <p className="text-text-muted">From: {m.courses.join(', ')}</p>}
                      </div>
                    ))}
                    <ul className="text-xs text-text-muted">
                      {a.courses.map((c, j) => (
                        <li key={j} className="flex justify-between gap-3"><span>{c.label}{c.in_progress ? ' (running)' : ''}</span><span className="tabular-nums">{Number(c.ects)}</span></li>
                      ))}
                    </ul>
                  </div>
                </details>
              </li>
            )
          })}
        </ul>
      </section>
      {match.points && (
        <section className="space-y-3 border-t border-border pt-8">
          <h2 className="font-serif text-2xl font-semibold">Points</h2>
          <p className="text-compact text-text-muted">This programme scores applicants on points.</p>
          <div className="flex flex-wrap items-end gap-x-10 gap-y-3">
            <Pill tone={match.points.verdict === 'pass' ? 'success' : match.points.verdict === 'fail' ? 'danger' : 'warning'}>{VERDICTS[match.points.verdict]}</Pill>
            <div><p className="text-compact text-text-muted">Curriculum</p><p className="font-serif text-3xl tabular-nums">{Number(match.points.curriculum)}</p></div>
            {match.points.grade !== null && <div><p className="text-compact text-text-muted">Grade</p><p className="font-serif text-3xl tabular-nums">{Number(match.points.grade)}</p></div>}
            <div><p className="text-compact text-text-muted">Total</p><p className="font-serif text-3xl tabular-nums">{Number(match.points.total)}</p></div>
          </div>
          <p className="max-w-xl text-compact text-text-muted">{match.points.message}</p>
        </section>
      )}
      <PrintSheet match={match} name={name} />
    </div>
  )
}

const HOW: [string, string][] = [
  ['The idea', 'Many German Master’s need minimum ECTS in certain subjects, for example 24 in mathematics. One semester is 30 ECTS. The app converts, sorts and compares, showing which subjects are met or short and by how much. It does not decide admission.'],
  ['Three steps', 'Enter the credits needed to graduate; confirm each course’s topic (both on the profile’s ECTS page); enter what the programme requires. A syllabus improves topic suggestions.'],
  ['Converting credits', 'Course ECTS = course credits × degree ECTS ÷ credits needed to graduate. Example: 4 × 240 ÷ 160 = 6 ECTS. Degree ECTS = semesters × 30.'],
  ['Your courses', 'A course counts only through its confirmed topic. Thesis and general courses never count; failed courses count 0.'],
  ['What a programme requires', 'Found in the Prüfungsordnung, Eignungsverfahren or Modulhandbuch. Save the link and date. A keyword ending in * also matches longer forms.'],
  ['Reading the result', 'See the result above. Spreadsheet and print give a course-by-course list for application forms.'],
  ['How it counts', 'No compensation between subjects. German grade = 1 + 3 × (best − yours) ÷ (best − lowest pass). Example: 1 + 3 × (10 − 8.5) ÷ (10 − 4) = 1.75.'],
  ['If something looks wrong', 'Course not counted: check its topic is confirmed and the area ticks it. No German grade: CGPA, scale and lowest pass are all needed.'],
]

function HowItWorks() {
  return (
    <div className="max-w-3xl space-y-2">
      <div className="flex flex-wrap items-start justify-between gap-3 pb-2">
        <div>
          <h2 className="font-serif text-xl font-medium">How credit matching works</h2>
          <p className="text-compact text-text-muted">Courses are measured against what the programme asks in each subject. It is an estimate, not an admission decision.</p>
        </div>
        <CreditGuide />
      </div>
      <ol className="divide-y divide-border border-y border-border">
        {HOW.map(([title, text], i) => (
          <li key={title} className="flex gap-5 py-5">
            <span className="w-4 font-serif text-text-muted">{i + 1}</span>
            <div><h3 className="text-base font-medium">{title}</h3><p className="text-compact text-text-muted">{text}</p></div>
          </li>
        ))}
      </ol>
    </div>
  )
}

const SUBS = ['result', 'rules', 'how'] as const

export function CreditMatchTab({ p }: { p: Detail }) {
  const query = useMatch(p.id)
  const [sub, setSub] = useSub(SUBS)
  if (query.error) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />
  if (!query.data) return <Loading />
  return (
    <div className="space-y-6">
      <SubTabs value={sub} onChange={setSub} items={[{ key: 'result', label: 'Result' }, { key: 'rules', label: 'What they require' }, { key: 'how', label: 'How it works' }]} />
      {sub === 'result' && (query.data.areas.length > 0 ? <Result match={query.data} name={p.university.name} /> : empty('Nothing to match yet. Add what the programme requires first.'))}
      {/* Keyed by programme, so what you are typing is not replaced by a background refresh. */}
      {sub === 'rules' && <RulesForm key={p.id} p={p} match={query.data} />}
      {sub === 'how' && <HowItWorks />}
    </div>
  )
}

const areaDraft = (a?: NonNullable<Rules['areas']>[number]) => ({
  name: a?.name ?? '', min_ects: blank(a?.min_ects), topics: a?.topics ?? [], core: a?.core ?? false,
  conditions_allowed: a?.conditions_allowed ?? true, takes_surplus: a?.takes_surplus ?? false, points: blank(a?.points),
  modules: (a?.modules ?? []).map((m) => ({ name: m.name, ects: blank(m.ects), keywords: m.keywords.join('\n') })),
})

const POINT_FIELDS = [
  ['pass_at', 'Score that passes outright'],
  ['fail_below', 'Rejected below'],
  ['grade_max', 'Most points for the grade'],
  ['grade_better_than', 'Grade points start better than'],
  ['grade_step', 'For every step of (grade)'],
  ['grade_per_step', 'Points per step'],
  ['other_max', 'Most points in the next stage'],
  ['final_pass_at', 'Score needed after the next stage'],
] as const

function draftOf(r: Rules) {
  const p = r.points
  return {
    degree_ects: blank(r.degree_ects), min_degree_ects: blank(r.min_degree_ects), method: blank(r.method),
    hours_per_ects: blank(r.hours_per_ects), split_courses: r.split_courses ?? true, areas: (r.areas ?? []).map(areaDraft),
    max_core_missing: blank(r.max_core_missing), conditional: r.conditional ?? 'unknown', conditional_max: blank(r.conditional_max),
    pass_grade: blank(r.pass_grade), grade_decimals: String(r.grade_decimals ?? 2), uses_points: Boolean(p),
    area_mode: p?.area_mode ?? 'all_or_nothing', part_step_counts: p?.part_step_counts ?? false,
    points: Object.fromEntries(POINT_FIELDS.map(([k]) => [k, blank(p?.[k] ?? (k === 'grade_per_step' ? 1 : null))])) as Record<string, string>,
    source_url: blank(r.source_url), checked_on: blank(r.checked_on), notes: blank(r.notes),
    module_threshold: String(r.module_threshold ?? 50), module_partial: r.module_partial ?? false,
    overlap: r.overlap ?? 'show', count_introductory: r.count_introductory ?? true,
    grade_best_ects: blank(r.grade_best_ects), min_transcript_ects: blank(r.min_transcript_ects),
  }
}
type Draft = ReturnType<typeof draftOf>

function bodyOf(d: Draft) {
  const { uses_points, area_mode, part_step_counts, points, areas, ...rest } = d
  return {
    ...Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, typeof v === 'string' ? orNull(v) : v])),
    conditional: d.conditional,
    grade_decimals: Number(d.grade_decimals),
    module_threshold: Number(d.module_threshold) || 50,
    areas: areas.map((a) => ({
      ...a, name: a.name.trim(), min_ects: a.min_ects || '0', points: orNull(a.points),
      modules: a.modules.map((m) => ({ name: m.name.trim(), ects: m.ects, keywords: m.keywords.split(/[\n,;]/).map((k) => k.trim()).filter(Boolean) })),
    })),
    points: uses_points
      ? { area_mode, part_step_counts, ...Object.fromEntries(Object.entries(points).map(([k, v]) => [k, orNull(v)])), grade_per_step: points.grade_per_step || '1' }
      : null,
  }
}

function RulesForm({ p, match }: { p: Detail; match: Match }) {
  const [draft, setDraft] = useState<Draft>(() => draftOf(match.rules))
  const queries = useQueryClient()
  const refresh = useRefreshAll()
  const save = useMutation({
    mutationFn: () => call(api.PUT('/api/programmes/{programme_id}/credit-rules', { params: { path: { programme_id: p.id } }, body: asInput(bodyOf(draft)) })),
    onSuccess: (next) => {
      refresh()
      queries.setQueryData(['credit-match', p.id], next)
    },
  })
  const copy = useMutation({
    mutationFn: (id: string) => call(api.GET('/api/programmes/{programme_id}/credit-match', { params: { path: { programme_id: id } } })),
    // Only fills the form; nothing is saved until you press Save.
    onSuccess: (other) => setDraft({ ...draftOf(other.rules), source_url: '', checked_on: '' }),
  })
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }))
  const setArea = (i: number, patch: Partial<Draft['areas'][number]>) =>
    setDraft((d) => ({ ...d, areas: d.areas.map((a, j) => (j === i ? { ...a, ...patch } : a)) }))
  const field = (key: 'degree_ects' | 'min_degree_ects' | 'hours_per_ects' | 'max_core_missing' | 'conditional_max' | 'pass_grade' | 'source_url' | 'checked_on' | 'notes' | 'method' | 'grade_decimals' | 'module_threshold' | 'grade_best_ects' | 'min_transcript_ects') => ({
    value: draft[key],
    onChange: (e: { target: { value: string } }) => set({ [key]: e.target.value }),
  })
  const grid = 'grid gap-3 sm:grid-cols-2 lg:grid-cols-3'
  const topicName = (key: string) => match.topics.find((x) => x.key === key)?.label ?? key
  const saved = (match.rules.areas ?? []).length > 0
  const addArea = () => set({ areas: [...draft.areas, areaDraft()] })
  return (
    <Block
      title="What this university requires"
      help={<Help title="What this university requires">{rulesHelp}</Help>}
      aside={saved ? `${match.areas.length} subject ${match.areas.length === 1 ? 'area' : 'areas'} saved` : 'Nothing saved yet'}
      intro="Copy the subject minimums from this programme's regulations. The app compares your courses with them."
      defaultOpen={!saved}
    >
      {match.sources.length > 0 && (
        <label className="flex flex-wrap items-center gap-2 text-xs text-text-muted">
          Start from another programme's rules
          <select
            aria-label="Start from another programme's rules"
            value=""
            onChange={(e) => e.target.value && copy.mutate(e.target.value)}
            className="min-h-9 min-w-0 max-w-full rounded-lg border border-border-strong bg-surface px-2 text-compact text-text"
          >
            <option value="">Choose…</option>
            {match.sources.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
        </label>
      )}
      <form
        className="space-y-3"
        onSubmit={(e: FormEvent) => { e.preventDefault(); save.mutate() }}
        onInvalidCapture={(e) => {
          // A wrong value inside a folded part is opened so the browser can point at it.
          for (let el = (e.target as Element).closest('details'); el; el = el.parentElement?.closest('details') ?? null) el.open = true
        }}
      >
        {draft.areas.length === 0 && empty('No subject areas yet. Add one for each subject the regulations list, for example Mathematics, 24 ECTS.')}
        {draft.areas.length > 0 && (
          <div aria-hidden className="flex gap-2 px-2 text-xs text-text-muted">
            <span className="flex-1">Subject area</span>
            <span className="w-24">Minimum ECTS</span>
            <span className="w-10" />
          </div>
        )}
        <ul className="space-y-2">
          {draft.areas.map((a, i) => (
            <li key={i} className="space-y-1 rounded-lg border border-border p-2">
              <div className="flex items-center gap-2">
                <input
                  aria-label={`Name of area ${i + 1}`} required maxLength={120} placeholder="Subject, e.g. Mathematics"
                  value={a.name} onChange={(e) => setArea(i, { name: e.target.value })}
                  className="min-w-0 flex-1 rounded-lg border border-border-strong bg-surface px-3"
                />
                <input
                  aria-label={`Minimum ECTS of area ${i + 1}`} required type="number" step="any" min="0" max="300"
                  value={a.min_ects} onChange={(e) => setArea(i, { min_ects: e.target.value })}
                  className="w-24 rounded-lg border border-border-strong bg-surface px-3"
                />
                <RemoveButton label={`Remove area ${i + 1}`} onClick={() => set({ areas: draft.areas.filter((_, j) => j !== i) })} />
              </div>
              <details>
                <summary className="cursor-pointer px-1 text-xs text-text-muted">
                  <span className={a.topics.length ? '' : 'text-warning'}>
                    {a.topics.length ? `Counts: ${a.topics.map(topicName).join(', ')}` : 'Choose which topics count'}
                  </span>
                  {a.modules.length > 0 && ` · ${a.modules.length} required ${a.modules.length === 1 ? 'module' : 'modules'}`}
                </summary>
                <div className="space-y-3 pt-2">
                  <div className="grid gap-x-4 sm:grid-cols-2 lg:grid-cols-3 [&_label]:min-h-8">
                    {match.topics.map((t) => (
                      <Checkbox
                        key={t.key}
                        label={t.label}
                        checked={a.topics.includes(t.key)}
                        onChange={(on) => setArea(i, { topics: on ? [...a.topics, t.key] : a.topics.filter((x) => x !== t.key) })}
                      />
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-x-5 border-t border-border pt-2 [&_label]:min-h-8">
                    <Checkbox label="Core subject" checked={a.core} onChange={(core) => setArea(i, { core })} />
                    <Checkbox label="A gap can be made up later (conditions allowed)" checked={a.conditions_allowed} onChange={(v) => setArea(i, { conditions_allowed: v })} />
                    <Checkbox label="Takes surplus from areas above" checked={a.takes_surplus} onChange={(v) => setArea(i, { takes_surplus: v })} />
                  </div>
                  {draft.uses_points && (
                    <div className="max-w-48"><Field label="Points for this area" type="number" step="any" min="0" value={a.points} onChange={(e) => setArea(i, { points: e.target.value })} /></div>
                  )}
                  {a.modules.map((m, k) => {
                    const setModule = (patch: Partial<typeof m>) => setArea(i, { modules: a.modules.map((x, j) => (j === k ? { ...x, ...patch } : x)) })
                    return (
                      <div key={k} className="space-y-2 rounded-lg bg-surface-muted p-2">
                        <div className="flex flex-wrap items-end gap-2">
                          <div className="min-w-0 flex-1 basis-full sm:basis-0"><Field label="Required module" required maxLength={200} value={m.name} onChange={(e) => setModule({ name: e.target.value })} /></div>
                          <div className="w-24"><Field label="ECTS" required type="number" step="any" min="0.5" max="60" value={m.ects} onChange={(e) => setModule({ ects: e.target.value })} /></div>
                          <RemoveButton label="Remove module" onClick={() => setArea(i, { modules: a.modules.filter((_, j) => j !== k) })} />
                        </div>
                        <TextArea label="Its topics, one per line (end a word with * to accept endings)" required rows={Math.min(12, Math.max(3, m.keywords.split('\n').length + 1))} value={m.keywords} onChange={(e) => setModule({ keywords: e.target.value })} />
                      </div>
                    )
                  })}
                  <button type="button" className="inline-flex min-h-9 items-center gap-2 text-compact font-medium text-accent" onClick={() => setArea(i, { modules: [...a.modules, { name: '', ects: '', keywords: '' }] })}>
                    <Plus aria-hidden className="size-4" /> Add a required module
                  </button>
                </div>
              </details>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className={draft.areas.length
            ? 'inline-flex min-h-9 items-center gap-2 rounded-lg border border-dashed border-border-strong px-3 text-compact font-medium text-accent'
            : headButton('primary')}
          onClick={addArea}
        >
          <Plus aria-hidden className="size-4" /> Add a subject area
        </button>
        {!draft.areas.length && <p className="text-xs text-text-muted">Save the rules to compare them with your courses.</p>}

        <details className="rounded-lg border border-border p-3">
          <summary className="cursor-pointer text-compact font-medium">
            More settings <span className="font-normal text-text-muted">(all optional): grade, conditional admission, points, source</span>
          </summary>
          <div className="space-y-4 pt-3">
<div className="space-y-3">
          <h3 className="text-sm font-medium">Counting</h3>
          <div className={grid}>
            <Field label="Your degree counts as (ECTS)" type="number" min="60" max="360" placeholder="Your own setting" {...field('degree_ects')} />
            <Field label="Minimum degree ECTS" type="number" min="0" max="360" {...field('min_degree_ects')} />
            <Select label="Conversion method" {...field('method')}>
              <option value="">Your own setting</option>
              <option value="proportional">Proportional</option>
              <option value="contact_hours">Contact hours</option>
              <option value="course_count">Equal share per course</option>
            </Select>
            <Field label="Hours in 1 ECTS" type="number" step="0.5" min="20" max="40" placeholder="Your own setting" {...field('hours_per_ects')} />
            <Select label="German grade" {...field('grade_decimals')}>
              <option value="2">Two decimals, rounded</option>
              <option value="1">One decimal, cut off</option>
            </Select>
            <Field label="Lowest pass grade on your scale" type="number" step="any" min="0" placeholder="From the Admission tab" {...field('pass_grade')} />
          </div>
          <div className={grid}>
            <Field label="Module needs this % of its topics" type="number" min="1" max="100" {...field('module_threshold')} />
            <Select label="Content taught twice" value={draft.overlap} onChange={(e) => set({ overlap: e.target.value as Draft['overlap'] })}>
              <option value="show">Count in full, and warn</option>
              <option value="discount">Count only once</option>
            </Select>
            <Field label="Grade from the best (ECTS)" type="number" step="any" min="1" max="360" placeholder="Your CGPA" {...field('grade_best_ects')} />
            <Field label="ECTS needed on the transcript to apply" type="number" step="any" min="1" max="360" {...field('min_transcript_ects')} />
          </div>
          <Checkbox label="A course may be split between areas" checked={draft.split_courses} onChange={(split_courses) => set({ split_courses })} />
          <Checkbox label="Introductory courses count towards areas and modules" checked={draft.count_introductory} onChange={(count_introductory) => set({ count_introductory })} />
          <Checkbox label="A module that falls short still counts the covered part" checked={draft.module_partial} onChange={(module_partial) => set({ module_partial })} />
        </div>

        <div className="space-y-3">
          <h3 className="text-sm font-medium">Shortfalls</h3>
          <div className={grid}>
            <Select label="Conditional admission" value={draft.conditional} onChange={(e) => set({ conditional: e.target.value as Draft['conditional'] })}>
              <option value="unknown">Not checked yet</option>
              <option value="allowed">Possible</option>
              <option value="none">None</option>
            </Select>
            {draft.conditional === 'allowed' && <Field label="Up to how many ECTS" type="number" step="any" min="0" {...field('conditional_max')} />}
            <Field label="Rejected when core areas lack (ECTS)" type="number" step="any" min="0" {...field('max_core_missing')} />
          </div>
        </div>

        <div className="space-y-3">
          <Checkbox label="This programme scores applicants with points" checked={draft.uses_points} onChange={(uses_points) => set({ uses_points })} />
          {draft.uses_points && (
            <>
              <div className={grid}>
                <Select label="A short area earns" value={draft.area_mode} onChange={(e) => set({ area_mode: e.target.value as Draft['area_mode'] })}>
                  <option value="all_or_nothing">No points</option>
                  <option value="proportional">Points in proportion</option>
                </Select>
                {POINT_FIELDS.map(([key, label]) => (
                  <Field key={key} label={label} type="number" step="any" min="0" value={draft.points[key]} onChange={(e) => set({ points: { ...draft.points, [key]: e.target.value } })} />
                ))}
              </div>
              <Checkbox label="A part step of the grade already earns its points" checked={draft.part_step_counts} onChange={(part_step_counts) => set({ part_step_counts })} />
            </>
          )}
        </div>

        <div className="space-y-3">
          <h3 className="text-sm font-medium">Source</h3>
          <div className={grid}>
            <UrlField label="Link to the regulations" {...field('source_url')} />
            <Field label="Checked on" type="date" {...field('checked_on')} />
          </div>
          <TextArea label="Notes" maxLength={4000} {...field('notes')} />
        </div>
          </div>
        </details>

        {(save.error || copy.error) && <Notice tone="danger">{(save.error ?? copy.error)!.message}</Notice>}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" busy={save.isPending}>Save rules</Button>
          {save.isSuccess && <Notice tone="success">Saved.</Notice>}
        </div>
      </form>
    </Block>
  )
}
