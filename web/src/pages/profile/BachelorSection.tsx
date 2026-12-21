// The bachelor's degree: the CGPA, the degree details, the grade scale and one row per semester,
// which opens a dialog with its marksheet and courses.
import { BookOpen, ChevronRight, TriangleAlert, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Modal } from '../../components/Modal'
import { FillPanel } from '../../components/profile/Documents'
import { Flags, Source } from '../../components/profile/Source'
import { Viewer } from '../../components/profile/Viewer'
import { ViewerContext, type Shown } from '../../components/profile/viewerContext'
import { Form, RemoveButton, useDraft } from '../../components/form'
import { headButton, Pill, Progress } from '../../components/layout'
import {
  AddButton,
  Cell,
  Panel,
  QuietCell,
  RowField,
  RowSelect,
  Segmented,
  StatTile,
} from '../../components/rows'
import { Button, Notice } from '../../components/ui'
import { api, call } from '../../lib/api'
import {
  asInput,
  text,
  threePlaces,
  twoPlaces,
  workedOut,
  useProfileChange,
  type Profile,
  type Semester,
} from '../../lib/profile'
import { useAccount, useUpdateMe } from '../../lib/me'
import { number, year } from './SchoolSection'

function Degree({ profile }: { profile: Profile }) {
  const record = profile.educations.find((e) => e.level === 'bachelor')
  const form = useDraft({
    institution: text(record?.institution),
    board: text(record?.board),
    stream: text(record?.stream),
    start_year: text(record?.start_year),
    end_year: text(record?.end_year),
    gpa_label: record?.gpa_label ?? 'SGPA',
    total_semesters: text(record?.total_semesters),
    printed_cgpa: text(record?.printed_cgpa),
  })
  const save = useProfileChange(() =>
    call(
      api.PUT('/api/profile/education/{level}', {
        params: { path: { level: 'bachelor' } },
        body: asInput(form.draft),
      }),
    ),
  )
  const field = (name: keyof typeof form.draft, label: string, props = {}) => (
    <RowField
      label={label}
      value={form.draft[name]}
      onChange={(event) => form.set({ [name]: event.target.value })}
      hint={<Source profile={profile} type="education" id={record?.id} field={name} />}
      {...props}
    />
  )

  return (
    <Form
      draft={form}
      onSave={() => save.mutate(undefined, { onSuccess: form.accept })}
      saving={save.isPending}
      saved={save.isSuccess}
      error={save.error}
    >
      <Panel
        title="Degree details"
        note="Used to check your marksheets against each other."
      >
        {field('institution', 'College')}
        {field('board', 'University')}
        {field('stream', 'Branch')}
        {field('start_year', 'Year started', year)}
        {field('end_year', 'Year of finishing', year)}
        {field('total_semesters', 'Number of semesters', {
          inputMode: 'numeric',
          pattern: '[0-9]+',
        })}
        <RowSelect
          label="Semester average is called"
          value={form.draft.gpa_label}
          onChange={(event) =>
            form.set({
              gpa_label: event.target.value as typeof form.draft.gpa_label,
            })
          }
        >
          {['SGPA', 'SGPI', 'CGPA'].map((label) => (
            <option key={label}>{label}</option>
          ))}
        </RowSelect>
        {field('printed_cgpa', 'Overall CGPA printed by the university', number)}
        <Source profile={profile} type="education" id={record?.id} pending />
      </Panel>
    </Form>
  )
}

function GradingScale({ profile, shown }: { profile: Profile; shown: boolean }) {
  const form = useDraft({
    entries: profile.grading_scale.map((e) => ({
      grade: e.grade,
      points: e.points,
    })),
  })
  const save = useProfileChange(() =>
    call(api.PUT('/api/profile/grading-scale', { body: asInput(form.draft) })),
  )
  const rows = form.draft.entries
  const change = (index: number, patch: Partial<(typeof rows)[number]>) =>
    form.set({
      entries: rows.map((row, i) => (i === index ? { ...row, ...patch } : row)),
    })

  return (
    // Hidden rather than removed, so typing survives closing it.
    <div hidden={!shown} className="pb-2">
      <Form
        draft={form}
        onSave={() => save.mutate(undefined, { onSuccess: form.accept })}
        saving={save.isPending}
        saved={save.isSuccess}
        error={save.error}
        label="Save scale"
      >
        <div className="space-y-2 rounded-lg border border-border bg-surface-muted px-4 py-3">
          <p className="text-compact text-text-muted">
            The points your university gives each grade. Needed unless the marksheet prints points
            per course. Nothing is assumed.
          </p>
          <ul className="space-y-2">
            {rows.map((row, index) => (
              <li key={index} className="grid max-w-md grid-cols-[1fr_1fr_auto] items-end gap-2">
                <Cell
                  labelled
                  label="Grade"
                  required
                  value={row.grade}
                  onChange={(grade) => change(index, { grade })}
                />
                <Cell
                  labelled
                  label="Points"
                  required
                  {...number}
                  value={row.points}
                  onChange={(points) => change(index, { points })}
                />
                <RemoveButton
                  label={`Remove grade ${row.grade}`}
                  onClick={() => form.set({ entries: rows.filter((_, i) => i !== index) })}
                />
              </li>
            ))}
          </ul>
          <AddButton onClick={() => form.set({ entries: [...rows, { grade: '', points: '' }] })}>
            Add grade
          </AddButton>
        </div>
      </Form>
    </div>
  )
}

interface Row {
  id?: string
  code: string
  name: string
  grade: string
  marks: string
  maximum: string
  credits: string
  grade_points: string
}

const blank: Row = {
  code: '',
  name: '',
  grade: '',
  marks: '',
  maximum: '',
  credits: '',
  grade_points: '',
}

const courseColumnsPlain =
  '@3xl:grid-cols-[minmax(0,1fr)_9rem_4.5rem_4.5rem_4.5rem_4.5rem] @3xl:items-center'
const courseColumns =
  '@3xl:grid-cols-[minmax(0,1fr)_9rem_4.5rem_4.5rem_4.5rem_4.5rem_4.5rem_4.5rem] @3xl:items-center'

/** The marksheet, courses and printed figure of one semester, in a dialog over the list. */
function SemesterDialog({
  profile,
  number: semesterNumber,
  semester,
  label,
  onClose,
}: {
  profile: Profile
  number: number
  semester: Semester | undefined
  label: string
  onClose: () => void
}) {
  const form = useDraft({
    printed_gpa: text(semester?.printed_gpa),
    courses: (semester?.courses ?? []).map((c): Row => ({
      id: c.id,
      code: text(c.code),
      name: text(c.name),
      grade: text(c.grade),
      marks: text(c.marks),
      maximum: text(c.maximum),
      credits: text(c.credits),
      grade_points: text(c.grade_points),
    })),
  })
  const params = { path: { number: semesterNumber } }
  const save = useProfileChange(() =>
    call(
      api.PUT('/api/profile/semesters/{number}', {
        params,
        body: asInput(form.draft),
      }),
    ),
  )
  const remove = useProfileChange(() =>
    call(api.DELETE('/api/profile/semesters/{number}', { params })),
  )
  const rows = form.draft.courses
  // Marksheets graded by letters do not print marks, so those columns stay out of the way.
  const [marks, setMarks] = useState(rows.some((r) => r.marks || r.maximum))
  const grid = marks ? courseColumns : courseColumnsPlain
  const change = (index: number, patch: Partial<Row>) =>
    form.set({
      courses: rows.map((row, i) => (i === index ? { ...row, ...patch } : row)),
    })

  const cell = (index: number, name: keyof Row, title: string, props = {}) => (
    <QuietCell
      label={title}
      value={rows[index][name] ?? ''}
      onChange={(value) => change(index, { [name]: value })}
      {...props}
    />
  )
  const flagged = (id: string | undefined) =>
    Boolean(
      id &&
      profile.provenance.some((p) => p.record_type === 'course' && p.record_id === id && !p.valid),
    )

  // The document being looked at is shown in the dialog: the page's own viewer is behind it.
  // From the review queue it is already open.
  const [query] = useSearchParams()
  const [shown, setShown] = useState<Shown | null>(() => {
    const file = profile.documents.find((d) => !d.superseded && d.slot === `semester:${semesterNumber}`)
    return query.has('review') && file ? { documentId: file.id, page: 1 } : null
  })
  const doc = shown && profile.documents.find((d) => d.id === shown.documentId)
  const status = statusOf(semester)
  const average = workedOut(semester?.gpa.value, semester?.printed_gpa)

  const body = (
    <div className="space-y-4">
      <FillPanel
        nested
        profile={profile}
        slot={`semester:${semesterNumber}`}
        title={`your semester ${semesterNumber} marksheet`}
        note="Upload it and the courses, credits, grades and printed figure are read for you. Check them, then save."
      />
      <Form
        draft={form}
        onSave={() => save.mutate(undefined, { onSuccess: form.accept })}
        saving={save.isPending}
        saved={save.isSuccess}
        error={save.error}
        label={`Save semester ${semesterNumber}`}
        actions={
          semester && (
            <Button
              variant="secondary"
              busy={remove.isPending}
              size="sm"
              onClick={() =>
                window.confirm(
                  `Delete semester ${semesterNumber} and its courses? Uploaded files stay.`,
                ) && remove.mutate(undefined, { onSuccess: form.accept })
              }
            >
              Delete semester
            </Button>
          )
        }
      >
        <div className="@container">
          <h3 className="pb-1 font-serif text-base font-medium">Courses</h3>
          <div
            aria-hidden
            className={`hidden gap-2 border-y border-border px-1 py-1 text-xs text-text-muted @3xl:grid ${grid}`}
          >
            {[
              'Course',
              'Code',
              'Credits',
              'Grade',
              'Points',
              ...(marks ? ['Marks', 'Out of'] : []),
              '',
            ].map((name, index) => (
              <span
                key={index}
                className={
                  ['Credits', 'Points', 'Marks', 'Out of'].includes(name)
                    ? 'text-right pr-3'
                    : 'pl-3'
                }
              >
                {name}
              </span>
            ))}
          </div>
          <ul>
            {rows.map((row, index) => {
              return (
                <li
                  key={row.id ?? index}
                  className={`grid grid-cols-3 gap-1 py-2 @3xl:gap-2 @3xl:px-1 @3xl:py-1 @3xl:[&_button]:min-h-8! @3xl:[&_input]:min-h-8! @3xl:[&>div:last-child>button]:size-8 ${grid} border-b border-border`}
                >
                  <div className="col-span-3 min-w-0 @3xl:col-span-1">
                    {cell(index, 'name', 'Course', { required: true })}
                  </div>
                  {cell(index, 'code', 'Code')}
                  {cell(index, 'credits', 'Credits', {
                    align: true,
                    ...number,
                  })}
                  {cell(index, 'grade', 'Grade')}
                  {cell(index, 'grade_points', 'Points', {
                    align: true,
                    ...number,
                  })}
                  {marks && cell(index, 'marks', 'Marks', { align: true, ...number })}
                  {marks &&
                    cell(index, 'maximum', 'Out of', {
                      align: true,
                      ...number,
                    })}
                  <div className="flex items-center justify-end gap-0.5 justify-self-end">
                    {flagged(row.id) && (
                      <TriangleAlert
                        data-review
                        aria-label="Check this row against the document"
                        className="size-4 text-warning"
                      />
                    )}
                    <RemoveButton
                      label={`Remove ${row.name || 'course'}`}
                      onClick={() =>
                        form.set({
                          courses: rows.filter((_, i) => i !== index),
                        })
                      }
                    />
                  </div>
                </li>
              )
            })}
          </ul>
          <div className="flex flex-wrap items-center gap-x-4">
            <AddButton onClick={() => form.set({ courses: [...rows, blank] })}>
              Add course
            </AddButton>
            <button
              type="button"
              onClick={() => setMarks(!marks)}
              className="min-h-9 rounded-md px-1 text-compact text-text-muted hover:text-text"
            >
              {marks ? 'Remove marks columns' : 'Add marks columns'}
            </button>
          </div>
        </div>
        <div className="flex items-center justify-between gap-3 rounded-lg border border-accent/30 bg-accent/10 px-4 py-1">
          <span className="text-sm font-medium">{label} on the marksheet</span>
          <div className="w-24">
            <QuietCell
              label={label}
              align
              {...number}
              value={form.draft.printed_gpa}
              onChange={(value) => form.set({ printed_gpa: value })}
            />
          </div>
        </div>
        {semester && <Flags calc={semester.gpa} />}
      </Form>
      {remove.error && <Notice tone="danger">{remove.error.message}</Notice>}
    </div>
  )

  return (
    <Modal label={`Semester ${semesterNumber}`} dirty={form.dirty} onClose={onClose} className="sm:max-w-6xl!" outside>
      {(close) => (
        <ViewerContext.Provider value={setShown}>
          <div className="flex max-h-dvh flex-col sm:max-h-[90dvh]">
            <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border bg-surface px-4 py-3 sm:px-5">
              <div className="min-w-0 flex-1">
                <h2 className="font-serif text-lg font-medium">Semester {semesterNumber}</h2>
                <p className="text-xs text-text-muted">
                  {semester?.gpa.credits ? `${semester.gpa.credits} credits` : 'No credits yet'}
                  {average && ` · ${label} ${average}`}
                </p>
              </div>
              <Pill tone={status.tone}>{status.label}</Pill>
              <Link to={`/profile/syllabus#semester-${semesterNumber}`} className={headButton('outline')}>
                <BookOpen aria-hidden className="size-4" />
                Syllabus
              </Link>
              <button
                type="button"
                aria-label="Close"
                title="Close"
                onClick={close}
                className="-mr-2 flex size-9 items-center justify-center rounded-lg text-text-muted hover:text-text"
              >
                <X aria-hidden className="size-4" />
              </button>
            </header>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
              {doc && (
                <Viewer
                  key={doc.id}
                  doc={doc}
                  page={shown.page}
                  onPage={(page) => setShown({ documentId: doc.id, page })}
                  onClose={() => setShown(null)}
                />
              )}
              {body}
            </div>
          </div>
        </ViewerContext.Provider>
      )}
    </Modal>
  )
}

const columns = '@xl:grid-cols-[5.5rem_minmax(0,1fr)_4.5rem_4.5rem_9.5rem_2.5rem] @xl:items-center'

function statusOf(semester: Semester | undefined): {
  label: string
  tone: 'success' | 'warning' | 'neutral'
} {
  const codes = semester?.gpa.flags.map((f) => f.code) ?? []
  if (codes.includes('gpa_mismatch')) return { label: 'Mismatch', tone: 'warning' }
  if (codes.includes('credits_missing')) return { label: 'Credits missing', tone: 'warning' }
  if (codes.includes('grade_points_missing')) return { label: 'Points missing', tone: 'warning' }
  if (semester?.printed_gpa && semester.gpa.value) return { label: 'Matches', tone: 'success' }
  return { label: 'Not checked', tone: 'neutral' }
}

function Col({ label, right, children }: { label: string; right?: boolean; children: ReactNode }) {
  return (
    <div
      className={`flex min-h-9 min-w-0 items-center gap-1 text-sm ${right ? '@xl:justify-end' : ''}`}
    >
      <span className="text-xs text-text-muted @xl:hidden">{label}</span>
      {children}
    </div>
  )
}

export function BachelorSection({ profile }: { profile: Profile }) {
  const record = profile.educations.find((e) => e.level === 'bachelor')
  const [extra, setExtra] = useState(0)
  // From the review queue, the first semester with something to check is already open.
  const [params] = useSearchParams()
  const [selected, setSelected] = useState<number | null>(() => {
    if (!params.has('review')) return null
    const pending = new Set(profile.provenance.filter((p) => !p.confirmed || !p.valid).map((p) => p.record_id))
    const found = profile.semesters.find((s) => s.gpa.flags.length || s.courses.some((c) => pending.has(c.id)))
    return found?.number ?? null
  })
  const [scaleShown, setScaleShown] = useState(false)
  const filed = profile.documents
    .filter((d) => d.slot.startsWith('semester:') && !d.superseded)
    .map((d) => ({ n: Number(d.slot.split(':')[1]), name: d.filename }))
  const count = Math.min(
    16,
    Math.max(
      record?.total_semesters ?? 0,
      extra,
      ...filed.map((f) => f.n),
      ...profile.semesters.map((s) => s.number),
    ),
  )
  const label = record?.gpa_label ?? 'SGPA'
  const numbers = Array.from({ length: count }, (_, i) => i + 1)
  const method = useAccount().preferences.cgpa_method ?? 'credits'
  const update = useUpdateMe()
  const cgpa = threePlaces(profile.cgpa.value)
  const printed = twoPlaces(record?.printed_cgpa)

  return (
    <div className="space-y-5">
      <Panel
        title="CGPA"
        note={
          method === 'average'
            ? `The ${label} of every semester, added up and divided by the number of semesters.`
            : `Σ(grade points × credits) ÷ total credits${
                profile.cgpa.credits ? `, over ${profile.cgpa.credits} credits` : ''
              }. A semester with missing credits is left out until they are added.`
        }
        action={
          <Segmented
            small
            label="Calculate by"
            value={method}
            onChange={(cgpa_method) => update.mutate({ cgpa_method })}
            options={[
              { value: 'credits', label: 'Credit weighted' },
              { value: 'average', label: `Average of ${label}` },
            ]}
          />
        }
      >
        <div className="grid gap-3 py-2 sm:grid-cols-3">
          <StatTile
            label="Computed"
            value={cgpa ?? '—'}
            note={cgpa ? undefined : 'Not available yet'}
          >
            {cgpa && <Progress value={Math.min(100, Number(cgpa) * 10)} />}
          </StatTile>
          <StatTile
            label="Printed on transcript"
            value={printed ?? '—'}
            note={printed ? undefined : 'Not entered'}
          />
          <StatTile
            label="Check"
            value={
              <span
                className={`text-2xl ${printed && cgpa ? (printed === cgpa ? 'text-success' : 'text-warning') : ''}`}
              >
                {printed && cgpa ? (printed === cgpa ? 'Matches' : 'Differs') : '—'}
              </span>
            }
            note={printed && cgpa ? undefined : 'Needs both figures'}
          />
        </div>
        <Flags calc={profile.cgpa} />
      </Panel>

      <Degree profile={profile} />

      <Panel
        title="Grade scale"
        note="The points your university gives each grade."
        action={
          <button
            type="button"
            aria-expanded={scaleShown}
            onClick={() => setScaleShown(!scaleShown)}
            className="min-h-9 shrink-0 rounded-md px-2 text-compact font-medium text-accent"
          >
            {scaleShown ? 'Close' : 'Edit scale'}
          </button>
        }
      >
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2 text-sm">
          {profile.grading_scale.length ? (
            profile.grading_scale.map((entry) => (
              <span key={entry.grade}>
                <span className="font-medium">{entry.grade}</span>{' '}
                <span className="text-text-muted">{entry.points}</span>
              </span>
            ))
          ) : (
            <span className="text-text-muted">Not set. Nothing is assumed.</span>
          )}
        </p>
        <GradingScale profile={profile} shown={scaleShown} />
      </Panel>

      <Panel
        title="Semesters"
        note="Select a semester to upload its marksheet and check its courses."
      >
        <div className="@container space-y-2 py-1">
          <div
            aria-hidden
            className={`mb-0! hidden gap-2 border-b border-border px-1 py-2 text-xs text-text-muted @xl:grid ${columns}`}
          >
            {['Semester', 'Marksheet', 'Credits', label, 'Status', ''].map((name, index) => (
              <span key={index} className={index === 2 || index === 3 ? 'text-right' : ''}>
                {name}
              </span>
            ))}
          </div>
          {!numbers.length && (
            <p className="text-compact text-text-muted">
              Enter the number of semesters below, or add one.
            </p>
          )}
          <ul>
            {numbers.map((n) => {
              const semester = profile.semesters.find((s) => s.number === n)
              const file = filed.find((f) => f.n === n)
              const status = statusOf(semester)
              return (
                <li key={n} className="border-b border-border">
                  {/* The whole row opens it; the name is the button for keyboard and screen readers. */}
                  <div
                    onClick={() => setSelected(n)}
                    className={`grid cursor-pointer grid-cols-2 items-center gap-2 rounded-md px-1 py-2 transition-colors hover:bg-surface-muted ${columns}`}
                  >
                    <button
                      type="button"
                      aria-haspopup="dialog"
                      className="min-h-9 text-left text-sm font-medium"
                    >
                      Semester {n}
                    </button>
                    <Col label="Marksheet">
                      {file ? (
                        <span className="break-all">{file.name}</span>
                      ) : (
                        <Pill tone="danger">Missing</Pill>
                      )}
                    </Col>
                    <Col label="Credits" right>
                      <span className="tabular-nums">{semester?.gpa.credits ?? '—'}</span>
                    </Col>
                    <Col label={label} right>
                      <span className="tabular-nums">
                        {workedOut(semester?.gpa.value, semester?.printed_gpa) ?? '—'}
                      </span>
                    </Col>
                    <Col label="Status">
                      <Pill tone={status.tone}>{status.label}</Pill>
                    </Col>
                    <ChevronRight aria-hidden className="size-4 justify-self-end text-text-muted" />
                  </div>
                </li>
              )
            })}
          </ul>
          {count < 16 && (
            <AddButton
              onClick={() => {
                setExtra(count + 1)
                setSelected(count + 1)
              }}
            >
              Add semester {count + 1}
            </AddButton>
          )}
        </div>
      </Panel>

      {selected !== null && (
        <SemesterDialog
          key={selected}
          profile={profile}
          number={selected}
          semester={profile.semesters.find((s) => s.number === selected)}
          label={label}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  )
}
