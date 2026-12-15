// The bachelor's degree: details, grading scale and one marksheet per semester.
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Documents } from '../../components/profile/Documents'
import { Figure, Flags, Source } from '../../components/profile/Source'
import { Form, grid, RemoveButton, Select, useDraft } from '../../components/form'
import { Button, Card, Field, Notice } from '../../components/ui'
import { api, call } from '../../lib/api'
import {
  asInput,
  text,
  twoPlaces,
  useProfileChange,
  type Profile,
  type Semester,
} from '../../lib/profile'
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
    <div>
      <Field
        label={label}
        value={form.draft[name]}
        onChange={(event) => form.set({ [name]: event.target.value })}
        {...props}
      />
      <Source profile={profile} type="education" id={record?.id} field={name} />
    </div>
  )

  return (
    <Card title="Bachelor's degree">
      <Form
        draft={form}
        onSave={() => save.mutate(undefined, { onSuccess: form.accept })}
        saving={save.isPending}
        saved={save.isSuccess}
        error={save.error}
      >
        <div className={grid}>
          {field('institution', 'College')}
          {field('board', 'University')}
          {field('stream', 'Branch')}
          {field('start_year', 'Year started', year)}
          {field('end_year', 'Year of finishing', year)}
          {field('total_semesters', 'Number of semesters', {
            inputMode: 'numeric',
            pattern: '[0-9]+',
          })}
          <Select
            label="Your university calls a semester average"
            value={form.draft.gpa_label}
            onChange={(event) =>
              form.set({ gpa_label: event.target.value as typeof form.draft.gpa_label })
            }
          >
            {['SGPA', 'SGPI', 'CGPA'].map((label) => (
              <option key={label}>{label}</option>
            ))}
          </Select>
          {field('printed_cgpa', 'Overall CGPA printed by the university', number)}
        </div>
        <Source profile={profile} type="education" id={record?.id} pending />
      </Form>
      <div className="space-y-2 rounded-lg border border-border p-3">
        <Figure label="Computed CGPA" value={twoPlaces(profile.cgpa.value)} />
        {profile.cgpa.credits && <Figure label="Credits counted" value={profile.cgpa.credits} />}
        <Flags calc={profile.cgpa} />
      </div>
    </Card>
  )
}

function GradingScale({ profile }: { profile: Profile }) {
  const form = useDraft({
    entries: profile.grading_scale.map((e) => ({ grade: e.grade, points: e.points })),
  })
  const save = useProfileChange(() =>
    call(api.PUT('/api/profile/grading-scale', { body: asInput(form.draft) })),
  )
  const rows = form.draft.entries
  const change = (index: number, patch: Partial<(typeof rows)[number]>) =>
    form.set({ entries: rows.map((row, i) => (i === index ? { ...row, ...patch } : row)) })

  return (
    <Card title="Grading scale">
      <p className="text-sm text-text-muted">
        The points your university gives each grade. Needed unless the marksheet prints points per
        course. Nothing is assumed.
      </p>
      <Form
        draft={form}
        onSave={() => save.mutate(undefined, { onSuccess: form.accept })}
        saving={save.isPending}
        saved={save.isSuccess}
        error={save.error}
        label="Save scale"
      >
        <ul className="space-y-2">
          {rows.map((row, index) => (
            <li key={index} className="flex items-end gap-2">
              <Field
                label="Grade"
                required
                value={row.grade}
                onChange={(event) => change(index, { grade: event.target.value })}
              />
              <Field
                label="Points"
                required
                {...number}
                value={row.points}
                onChange={(event) => change(index, { points: event.target.value })}
              />
              <RemoveButton
                label={`Remove grade ${row.grade}`}
                onClick={() => form.set({ entries: rows.filter((_, i) => i !== index) })}
              />
            </li>
          ))}
        </ul>
        <Button
          variant="secondary"
          onClick={() => form.set({ entries: [...rows, { grade: '', points: '' }] })}
        >
          <Plus aria-hidden className="size-4" />
          Add grade
        </Button>
      </Form>
    </Card>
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

function SemesterCard({
  profile,
  number: semesterNumber,
  semester,
  label,
}: {
  profile: Profile
  number: number
  semester: Semester | undefined
  label: string
}) {
  const [open, setOpen] = useState(false)
  const form = useDraft({
    printed_gpa: text(semester?.printed_gpa),
    courses: (semester?.courses ?? []).map(
      (c): Row => ({
        id: c.id,
        code: text(c.code),
        name: text(c.name),
        grade: text(c.grade),
        marks: text(c.marks),
        maximum: text(c.maximum),
        credits: text(c.credits),
        grade_points: text(c.grade_points),
      }),
    ),
  })
  const params = { path: { number: semesterNumber } }
  const save = useProfileChange(() =>
    call(api.PUT('/api/profile/semesters/{number}', { params, body: asInput(form.draft) })),
  )
  const remove = useProfileChange(() =>
    call(api.DELETE('/api/profile/semesters/{number}', { params })),
  )
  const rows = form.draft.courses
  const change = (index: number, patch: Partial<Row>) =>
    form.set({ courses: rows.map((row, i) => (i === index ? { ...row, ...patch } : row)) })

  const column = (index: number, name: keyof Row, title: string, props = {}) => (
    <Field
      label={title}
      value={rows[index][name] ?? ''}
      onChange={(event) => change(index, { [name]: event.target.value })}
      {...props}
    />
  )

  return (
    <section className="rounded-lg border border-border bg-surface">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex min-h-14 w-full flex-wrap items-center justify-between gap-2 px-4 text-left"
      >
        <span className="font-semibold">Semester {semesterNumber}</span>
        <span className="text-sm text-text-muted tabular-nums">
          {semester
            ? `${semester.courses.length} ${semester.courses.length === 1 ? 'course' : 'courses'}, ${label} ${twoPlaces(semester.gpa.value) ?? 'not ready'}`
            : 'Not entered'}
        </span>
      </button>
      {/* Hidden rather than removed, so typing survives closing it. */}
      <div hidden={!open} className="space-y-4 border-t border-border p-4">
        <Documents
          profile={profile}
          slot={`semester:${semesterNumber}`}
          title={`Semester ${semesterNumber} marksheet`}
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
          <ul className="space-y-3">
            {rows.map((row, index) => (
              <li key={row.id ?? index} className="space-y-2 rounded-lg border border-border p-3">
                <div className="flex items-end gap-2">
                  <div className="min-w-0 flex-1">
                    {column(index, 'name', 'Course', { required: true })}
                  </div>
                  <RemoveButton
                    label={`Remove ${row.name || 'course'}`}
                    onClick={() => form.set({ courses: rows.filter((_, i) => i !== index) })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {column(index, 'code', 'Code')}
                  {column(index, 'credits', 'Credits', number)}
                  {column(index, 'grade', 'Grade')}
                  {column(index, 'grade_points', 'Grade points', number)}
                  {column(index, 'marks', 'Marks', number)}
                  {column(index, 'maximum', 'Out of', number)}
                </div>
                <Source profile={profile} type="course" id={row.id} />
              </li>
            ))}
          </ul>
          <Button variant="secondary" onClick={() => form.set({ courses: [...rows, blank] })}>
            <Plus aria-hidden className="size-4" />
            Add course
          </Button>
          <div className="max-w-xs">
            <Field
              label={`${label} printed on the marksheet`}
              {...number}
              value={form.draft.printed_gpa}
              onChange={(event) => form.set({ printed_gpa: event.target.value })}
            />
            <Source profile={profile} type="semester" id={semester?.id} />
          </div>
        </Form>
        {semester && (
          <div className="space-y-2 rounded-lg border border-border p-3">
            <Figure label={`Computed ${label}`} value={twoPlaces(semester.gpa.value)} />
            <Flags calc={semester.gpa} />
          </div>
        )}
        {remove.error && <Notice tone="danger">{remove.error.message}</Notice>}
      </div>
    </section>
  )
}

export function BachelorSection({ profile }: { profile: Profile }) {
  const record = profile.educations.find((e) => e.level === 'bachelor')
  const [extra, setExtra] = useState(0)
  const filed = profile.documents
    .filter((d) => d.slot.startsWith('semester:'))
    .map((d) => Number(d.slot.split(':')[1]))
  const count = Math.min(
    16,
    Math.max(record?.total_semesters ?? 0, extra, ...filed, ...profile.semesters.map((s) => s.number)),
  )
  const label = record?.gpa_label ?? 'SGPA'

  return (
    <div className="space-y-4">
      <Degree profile={profile} />
      <GradingScale profile={profile} />
      {Array.from({ length: count }, (_, i) => i + 1).map((semesterNumber) => (
        <SemesterCard
          key={semesterNumber}
          profile={profile}
          number={semesterNumber}
          semester={profile.semesters.find((s) => s.number === semesterNumber)}
          label={label}
        />
      ))}
      {count < 16 && (
        <Button variant="secondary" onClick={() => setExtra(count + 1)}>
          <Plus aria-hidden className="size-4" />
          Add semester {count + 1}
        </Button>
      )}
    </div>
  )
}
