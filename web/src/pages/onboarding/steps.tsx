// The eleven steps of the setup wizard. Each reads and writes through the same API calls as the
// profile tabs, so nothing here has a rule of its own.
import { Check, LoaderCircle, Plus, Upload } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useDraft } from '../../components/form'
import { api, call, type MeUpdate } from '../../lib/api'
import { COUNTRIES, TERMS, termName } from '../../lib/countries'
import { useAccount, useUpdateMe } from '../../lib/me'
import {
  asInput,
  profileKey,
  text,
  useProfileChange,
  type Education,
  type Experience,
  uploadDocument,
  type TestRecord,
  type Level,
  type Profile,
  type Semester,
} from '../../lib/profile'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Notice } from '../../components/ui'
import { normalizeUrl } from '../../lib/url'
import {
  calculateOverall,
  isCalculated,
  kindOf,
  TEST_KINDS,
} from '../../lib/testScores'
import {
  DropZone,
  Dropdown,
  EntryRow,
  Extracted,
  Fields,
  OrType,
  StepFrame,
  WField,
  type Nav,
} from './parts'

export interface StepProps {
  profile: Profile
  nav: Nav
}

const number = { inputMode: 'decimal', pattern: '[0-9]*\\.?[0-9]*' } as const
const yearInput = { inputMode: 'numeric', pattern: '[0-9]{4}' } as const

/** Personal: passport upload and the identity fields. */
export function PersonalStep({ profile, nav }: StepProps) {
  const form = useDraft(
    Object.fromEntries(Object.entries(profile.personal).map(([key, value]) => [key, text(value)])),
  )
  const save = useProfileChange(() =>
    call(api.PUT('/api/profile/personal', { body: asInput(form.draft) })),
  )
  const field = (name: string, label: string, props = {}) => (
    <WField
      label={label}
      value={form.draft[name] ?? ''}
      onChange={(event) => form.set({ [name]: event.target.value })}
      {...props}
    />
  )
  return (
    <StepFrame
      title="About you"
      note="Your name as it appears on official documents. Passport details are only asked for when a step needs them."
      nav={nav}
      dirty={form.dirty}
      saving={save.isPending}
      onSave={() => save.mutateAsync().then(form.accept)}
    >
      <DropZone profile={profile} slot="passport" label="Upload passport photo page" />
      <OrType />
      <div className="space-y-3">
        {field('legal_name', 'Legal name', { placeholder: 'As in your passport' })}
        <Fields>
          {field('date_of_birth', 'Date of birth', { type: 'date' })}
          {field('nationality', 'Nationality')}
        </Fields>
      </div>
    </StepFrame>
  )
}

/** The body the API wants for a school record, keeping every subject as it is. */
function schoolBody(record: Education | undefined, patch: Record<string, string>) {
  return asInput({
    board: text(record?.board),
    institution: text(record?.institution),
    stream: text(record?.stream),
    end_year: text(record?.end_year),
    percentage_rule: record?.percentage_rule ?? 'all',
    best_n: text(record?.best_n),
    printed_percentage: text(record?.printed_percentage),
    subjects: (record?.subjects ?? []).map((s) => ({
      id: s.id,
      code: text(s.code),
      name: text(s.name),
      marks: text(s.marks),
      maximum: text(s.maximum),
      grade: text(s.grade),
      counts: s.counts,
    })),
    ...patch,
  })
}

export function SchoolStep({ profile, nav, level }: StepProps & { level: Level }) {
  const record = profile.educations.find((e) => e.level === level)
  const label = level === 'school10' ? '10th' : '12th'
  const form = useDraft({
    board: text(record?.board),
    end_year: text(record?.end_year),
    printed_percentage: text(record?.printed_percentage),
  })
  const save = useProfileChange(() =>
    call(
      api.PUT('/api/profile/education/{level}', {
        params: { path: { level } },
        body: schoolBody(record, form.draft),
      }),
    ),
  )
  const note = (name: string) => (
    <Extracted profile={profile} type="education" id={record?.id} field={name} />
  )
  return (
    <StepFrame
      title={`${label} marks`}
      note="Upload your marksheet, or add the figures yourself. Subjects and the computed percentage are on your profile."
      nav={nav}
      dirty={form.dirty}
      saving={save.isPending}
      onSave={() => save.mutateAsync().then(form.accept)}
    >
      <DropZone profile={profile} slot={level} label={`Upload ${label} marksheet`} />
      <OrType />
      <Fields>
        <WField
          label="Board"
          value={form.draft.board}
          onChange={(event) => form.set({ board: event.target.value })}
          note={note('board')}
        />
        <WField
          label="Year"
          {...yearInput}
          value={form.draft.end_year}
          onChange={(event) => form.set({ end_year: event.target.value })}
          note={note('end_year')}
        />
        <WField
          label="Printed percentage"
          {...number}
          value={form.draft.printed_percentage}
          onChange={(event) => form.set({ printed_percentage: event.target.value })}
          note={note('printed_percentage')}
        />
      </Fields>
    </StepFrame>
  )
}

/** Semester 1..n as cards; the chosen one opens below with its upload and printed figure. */
function SemesterPanel({
  profile,
  number: n,
  semester,
  label,
  ensureDegree,
}: {
  profile: Profile
  number: number
  semester: Semester | undefined
  label: string
  ensureDegree: () => Promise<unknown>
}) {
  const queries = useQueryClient()
  const form = useDraft({ printed_gpa: text(semester?.printed_gpa) })
  const save = useProfileChange(async () => {
    await ensureDegree()
    return call(
      api.PUT('/api/profile/semesters/{number}', {
        params: { path: { number: n } },
        body: asInput({
          printed_gpa: form.draft.printed_gpa,
          courses: (semester?.courses ?? []).map((c) => ({
            id: c.id,
            code: text(c.code),
            name: text(c.name),
            grade: text(c.grade),
            marks: text(c.marks),
            maximum: text(c.maximum),
            credits: text(c.credits),
            grade_points: text(c.grade_points),
          })),
        }),
      }),
    )
  })
  return (
    <div className="space-y-4 rounded-xl border border-border bg-surface p-4">
      <p className="text-[13px] font-medium">Semester {n}</p>
      <DropZone
        profile={profile}
        slot={`semester:${n}`}
        ensure={async () => {
          await ensureDegree()
          // A semester has to exist before a file can belong to it.
          if (!semester) {
            await call(
              api.PUT('/api/profile/semesters/{number}', {
                params: { path: { number: n } },
                body: asInput({ printed_gpa: '', courses: [] }),
              }),
            ).then((p) => queries.setQueryData(profileKey, p))
          }
          return `semester:${n}`
        }}
        label={`Upload semester ${n} marksheet`}
      />
      <OrType />
      <div className="flex items-end gap-3">
        <WField
          className="flex-1"
          label={`Printed ${label}`}
          {...number}
          value={form.draft.printed_gpa}
          onChange={(event) => form.set({ printed_gpa: event.target.value })}
          note={<Extracted profile={profile} type="semester" id={semester?.id} field="printed_gpa" />}
        />
        <button
          type="button"
          disabled={!form.dirty || save.isPending}
          onClick={() => save.mutateAsync().then(form.accept)}
          className="inline-flex h-8 items-center rounded-md border border-border-strong bg-surface px-3 text-[13px] font-medium disabled:opacity-50"
        >
          {save.isPending ? 'Saving…' : 'Save'}
        </button>
      </div>
      {save.error && <p className="text-xs text-danger">{save.error.message}</p>}
    </div>
  )
}

export function BachelorStep({ profile, nav }: StepProps) {
  const queries = useQueryClient()
  const record = profile.educations.find((e) => e.level === 'bachelor')
  const count = record?.total_semesters ?? 8
  const label = record?.gpa_label === 'SGPA' ? 'SGPA' : 'SGPI'
  const [chosen, setChosen] = useState<number | null>(null)

  // The degree record has to exist before a semester can be saved under it.
  async function ensureDegree() {
    if (record) return
    const next = await call(
      api.PUT('/api/profile/education/{level}', {
        params: { path: { level: 'bachelor' } },
        body: asInput({
          institution: '',
          board: '',
          stream: '',
          start_year: '',
          end_year: '',
          gpa_label: 'SGPI',
          total_semesters: '8',
          printed_cgpa: '',
        }),
      }),
    )
    queries.setQueryData(profileKey, next)
  }

  return (
    <StepFrame
      title="Your B.Tech semesters"
      note="Add each semester’s grade card. We’ll check every SGPI against the courses and credits."
      nav={nav}
    >
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {Array.from({ length: count }, (_, i) => i + 1).map((n) => {
          const semester = profile.semesters.find((s) => s.number === n)
          const docs = profile.documents.filter((d) => d.slot === `semester:${n}` && !d.superseded)
          const reading = docs.some((d) => d.extraction === 'queued')
          const done = Boolean(semester?.printed_gpa)
          const started = done || Boolean(semester) || docs.length > 0
          return (
            <button
              key={n}
              type="button"
              aria-pressed={chosen === n}
              onClick={() => setChosen(chosen === n ? null : n)}
              className={`flex min-h-[76px] flex-col items-center justify-center gap-1.5 rounded-lg border px-2 py-3 text-center ${
                started ? 'border-border bg-surface' : 'border-dashed border-border-strong'
              } ${chosen === n ? 'ring-1 ring-accent' : ''}`}
            >
              <span className="text-xs font-medium">Semester {n}</span>
              <span className="flex items-center justify-center gap-1.5 text-[11px] whitespace-nowrap text-text-muted">
                {reading ? (
                  <span className="inline-flex items-center gap-1.5 text-accent">
                    <LoaderCircle aria-hidden className="size-3 animate-spin" />
                    Reading…
                  </span>
                ) : done ? (
                  <>
                    <Check aria-hidden className="size-3 text-success" />
                    {label} {Number(semester!.printed_gpa).toFixed(2)}
                  </>
                ) : started ? (
                  'Added'
                ) : (
                  <>
                    <Upload aria-hidden className="size-3" />
                    Upload or type
                  </>
                )}
              </span>
            </button>
          )
        })}
      </div>
      {chosen && (
        <SemesterPanel
          key={chosen}
          profile={profile}
          number={chosen}
          semester={profile.semesters.find((s) => s.number === chosen)}
          label={label}
          ensureDegree={ensureDegree}
        />
      )}
      <p className="text-[11px] leading-snug text-text-muted">
        Each semester has its own upload. Values read from a document are marked as extracted, so
        you can check them later. Courses and the CGPA are on your profile.
      </p>
    </StepFrame>
  )
}

export function SyllabusStep({ profile, nav }: StepProps) {
  const docs = profile.documents.filter((d) => d.slot === 'syllabus' && !d.superseded)
  return (
    <StepFrame
      eyebrow="Optional · upload"
      title="Your syllabus"
      note="The B.Tech syllabus, so each course can be matched to its content for prerequisite checks. It is split into subjects after upload."
      nav={nav}
    >
      <DropZone profile={profile} slot="syllabus" label="Upload syllabus" />
      {docs.length === 0 && (
        <p className="text-[11px] text-text-muted">
          You can add it later from the Syllabus tab of your profile.
        </p>
      )}
    </StepFrame>
  )
}

const TEST_OPTIONS = TEST_KINDS.map((k) => ({ value: k.label, label: k.label }))

/** One attempt at a test, with the parts that test is made of. */
function TestForm({
  profile,
  nav,
  start,
  list,
  onSaved,
}: StepProps & {
  start: TestRecord | undefined
  list: ReactNode
  /** Called after "Save and add another", to open a blank form. */
  onSaved: () => void
}) {
  const queries = useQueryClient()
  const [id, setId] = useState(start?.id)
  const test = profile.tests.find((t) => t.id === id)
  const [kindLabel, setKindLabel] = useState<string | null>(
    start ? kindOf(start.name).label : null,
  )
  const kind = TEST_KINDS.find((k) => k.label === kindLabel)
  const form = useDraft({
    name: text(test?.name),
    test_date: text(test?.test_date),
    score: text(test?.score),
    sections: (test?.sections ?? []).map((x) => ({ name: x.name, score: text(x.score) })),
  })
  const { draft } = form
  const calculated = kind && isCalculated(kind)
  const overall = calculated ? calculateOverall(kind, draft.sections) : draft.score
  const name = kind ? (kind.name || draft.name).trim() : ''

  function choose(label: string) {
    const next = TEST_KINDS.find((k) => k.label === label)!
    setKindLabel(label)
    form.set({
      name: next.name || (kindOf(draft.name).name ? '' : draft.name),
      sections: next.sections.map((section) => ({
        name: section,
        score: draft.sections.find((x) => x.name === section)?.score ?? '',
      })),
    })
  }
  const setPart = (part: string, score: string) =>
    form.set({ sections: draft.sections.map((x) => (x.name === part ? { ...x, score } : x)) })

  /** Saves what is typed; creates the record first if it is new. Returns its id. */
  async function persist(): Promise<string> {
    let target = id
    if (!target) {
      const before = new Set(profile.tests.map((t) => t.id))
      const created = await call(
        api.POST('/api/profile/tests', {
          body: asInput({ name: name || 'Test', sections: draft.sections }),
        }),
      )
      queries.setQueryData(profileKey, created)
      target = created.tests.find((t) => !before.has(t.id))?.id
      if (!target) throw new Error('Could not start the test record.')
      setId(target)
    }
    const next = await call(
      api.PUT('/api/profile/tests/{test_id}', {
        params: { path: { test_id: target } },
        body: asInput({
          name: name || test?.name || 'Test',
          test_date: draft.test_date,
          expiry_date: text(test?.expiry_date),
          score: overall,
          sections: draft.sections,
          use_score: test?.use_score ?? true,
        }),
      }),
    )
    queries.setQueryData(profileKey, next)
    return target
  }

  /** Says what is wrong, in the person's words, before anything is sent. */
  function validate() {
    if (!kind) throw new Error('Choose which test this is.')
    if (!kind.name && !draft.name.trim()) throw new Error('Enter the name of the test.')
    for (const part of draft.sections) {
      if (part.score.trim() === '') continue
      const n = Number(part.score)
      if (!Number.isFinite(n)) throw new Error(`${part.name} must be a number.`)
      if (kind.range && (n < kind.range[0] || n > kind.range[1])) {
        throw new Error(`${kind.label} ${part.name} must be between ${kind.range[0]} and ${kind.range[1]}.`)
      }
      if (kind.step && Math.abs(n / kind.step - Math.round(n / kind.step)) > 1e-9) {
        throw new Error(`${kind.label} ${part.name} goes up in steps of ${kind.step}.`)
      }
    }
    if (!calculated && draft.score.trim() !== '' && !Number.isFinite(Number(draft.score))) {
      throw new Error('The overall score must be a number.')
    }
  }
  const save = useMutation({
    mutationFn: async () => {
      validate()
      return persist()
    },
  })
  const note = (field: string) => <Extracted profile={profile} type="test" id={id} field={field} />

  return (
    <StepFrame
      title="Tests"
      note="IELTS, TOEFL, GRE, DMAT or any other. Add every attempt; you choose which score to use."
      nav={nav}
      dirty={form.dirty}
      saving={save.isPending}
      onSave={() => save.mutateAsync().then(form.accept)}
    >
      {list}
      <DropZone
        profile={profile}
        slot={id ? `test:${id}` : null}
        ensure={() => persist().then((made) => `test:${made}`)}
        label="Upload a score report"
      />
      <OrType />
      <Fields>
        <Dropdown
          label="Test"
          placeholder="Choose a test"
          value={kindLabel ?? ''}
          options={TEST_OPTIONS}
          onChange={choose}
        />
        <WField
          label="Date"
          type="date"
          value={draft.test_date}
          onChange={(event) => form.set({ test_date: event.target.value })}
          note={note('test_date')}
        />
      </Fields>
      {kind && !kind.name && (
        <WField
          label="Test name"
          placeholder="TestDaF, GMAT, …"
          value={draft.name}
          onChange={(event) => form.set({ name: event.target.value })}
          note={note('name')}
        />
      )}
      {kind && kind.sections.length > 0 && (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-x-3.5 gap-y-3 sm:grid-cols-4">
            {draft.sections.map((part) => (
              <WField
                key={part.name}
                label={part.name}
                inputMode="decimal"
                pattern="[0-9]*\.?[0-9]*"
                min={kind.range?.[0]}
                max={kind.range?.[1]}
                value={part.score}
                onChange={(event) => setPart(part.name, event.target.value)}
              />
            ))}
          </div>
          {kind.hint && <p className="text-[11px] text-text-muted">{kind.hint}</p>}
        </div>
      )}
      {kind && (
        <div className="grid gap-x-3.5 sm:grid-cols-2">
          <WField
            label={calculated ? 'Overall score (calculated)' : 'Overall score'}
            inputMode="decimal"
            readOnly={calculated}
            placeholder={calculated ? 'Fills in automatically' : ''}
            value={overall}
            onChange={(event) => form.set({ score: event.target.value })}
            note={note('score')}
          />
        </div>
      )}
      {form.dirty && (
        <AddAnother
          busy={save.isPending}
          label="Save and add another test"
          onClick={() => save.mutateAsync().then(onSaved)}
        />
      )}
      {save.error && <Notice tone="danger">{save.error.message}</Notice>}
    </StepFrame>
  )
}

export function TestsStep({ profile, nav }: StepProps) {
  const [editing, setEditing] = useState<string | null>(null)
  const [round, setRound] = useState(0)
  const remove = useProfileChange((id: string) =>
    call(api.DELETE('/api/profile/tests/{test_id}', { params: { path: { test_id: id } } })),
  )
  const list = profile.tests.length > 0 && (
    <ul className="space-y-2" aria-label="Added tests">
      {profile.tests.map((t) => (
        <EntryRow
          key={t.id}
          title={`${t.name}${t.score ? ` · ${t.score}` : ''}`}
          detail={t.test_date ?? undefined}
          active={editing === t.id}
          onEdit={() => setEditing(t.id)}
          onRemove={() => {
            if (!window.confirm(`Remove ${t.name}?`)) return
            if (editing === t.id) setEditing(null)
            remove.mutate(t.id)
          }}
        />
      ))}
    </ul>
  )
  return (
    <TestForm
      key={`${editing ?? 'new'}-${round}`}
      profile={profile}
      nav={nav}
      start={profile.tests.find((t) => t.id === editing)}
      list={list}
      onSaved={() => {
        setEditing(null)
        setRound(round + 1)
      }}
    />
  )
}

export function ApsStep({ profile, nav }: StepProps) {
  const me = useAccount()
  const form = useDraft({
    status: profile.aps.status ?? '',
    applied_on: text(profile.aps.applied_on),
    issued_on: text(profile.aps.issued_on),
    certificate_number: text(profile.aps.certificate_number),
  })
  const save = useProfileChange(() =>
    call(api.PUT('/api/profile/aps', { body: asInput(form.draft) })),
  )
  const note = (name: string) => <Extracted profile={profile} type="aps" id={me.user_id} field={name} />
  return (
    <StepFrame
      title="APS certificate"
      note="Needed for German applications. Skip if you’re only applying to the US."
      nav={nav}
      dirty={form.dirty}
      saving={save.isPending}
      onSave={() => save.mutateAsync().then(form.accept)}
    >
      <DropZone profile={profile} slot="aps" label="Upload APS certificate" />
      <OrType />
      <Fields>
        <WField
          label="Certificate number"
          placeholder="APS/IND/…"
          value={form.draft.certificate_number}
          onChange={(event) => form.set({ certificate_number: event.target.value })}
          note={note('certificate_number')}
        />
        <WField
          label="Issued on"
          type="date"
          value={form.draft.issued_on}
          onChange={(event) =>
            form.set({
              issued_on: event.target.value,
              // A date of issue means the certificate has arrived.
              ...(event.target.value && !form.draft.status ? { status: 'received' } : {}),
            })
          }
          note={note('issued_on')}
        />
      </Fields>
    </StepFrame>
  )
}

/** A button under a form that saves it and opens a blank one. */
function AddAnother({ label, busy, onClick }: { label: string; busy?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      disabled={busy}
      onClick={onClick}
      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border-strong bg-surface px-3 text-[13px] font-medium hover:bg-surface-muted disabled:opacity-60"
    >
      {busy ? <LoaderCircle aria-hidden className="size-3.5 animate-spin" /> : <Plus aria-hidden className="size-3.5" />}
      {label}
    </button>
  )
}

const areaClass =
  'min-h-[72px] w-full rounded-md border border-border-strong bg-surface px-3 py-2 text-base text-text sm:text-[13px] ' +
  'placeholder:text-text-muted/70 hover:border-text-muted focus:border-accent'

export function LettersStep({ profile, nav }: StepProps) {
  const [kind, setKind] = useState<'sop' | 'lor'>('sop')
  const [title, setTitle] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const letters = profile.documents.filter((d) => (d.slot === 'sop' || d.slot === 'lor') && !d.superseded)

  const add = useProfileChange(async () => {
    const before = new Set(profile.documents.map((d) => d.id))
    const uploaded = await uploadDocument(file!, kind)
    const made = uploaded.documents.find((d) => d.slot === kind && !before.has(d.id))
    if (!made) return uploaded
    return call(
      api.PATCH('/api/documents/{document_id}', {
        params: { path: { document_id: made.id } },
        body: asInput({ title: title.trim() }),
      }),
    )
  })
  const remove = useProfileChange((id: string) =>
    call(api.DELETE('/api/documents/{document_id}', { params: { path: { document_id: id } } })),
  )
  const clear = () => {
    setFile(null)
    setTitle('')
  }
  const submit = async () => {
    if (!file) throw new Error('Choose the file first.')
    if (!title.trim()) throw new Error('Give the letter a title.')
    await add.mutateAsync()
    clear()
  }
  const dirty = Boolean(file || title.trim())

  return (
    <StepFrame
      title="SOPs and recommendation letters"
      note="Stored only. Every letter needs a title; link them to applications later."
      nav={nav}
      dirty={dirty}
      saving={add.isPending}
      onSave={submit}
    >
      {letters.length > 0 && (
        <ul className="space-y-2" aria-label="Added letters">
          {letters.map((d) => (
            <EntryRow
              key={d.id}
              title={d.title}
              detail={`${d.slot === 'sop' ? 'Statement of purpose' : 'Recommendation letter'} · ${d.filename}`}
              onRemove={() => window.confirm(`Remove "${d.title}"?`) && remove.mutate(d.id)}
            />
          ))}
        </ul>
      )}
      <div
        role="group"
        aria-label="Kind of document"
        className="inline-flex rounded-md border border-border-strong p-0.5 text-[12px]"
      >
        {(
          [
            ['sop', 'SOP'],
            ['lor', 'LOR'],
          ] as const
        ).map(([value, name]) => (
          <button
            key={value}
            type="button"
            aria-pressed={kind === value}
            onClick={() => setKind(value)}
            className={`h-7 rounded px-3 font-medium ${
              kind === value ? 'bg-text text-surface' : 'text-text-muted'
            }`}
          >
            {name}
          </button>
        ))}
      </div>
      <DropZone
        profile={profile}
        slot={null}
        picked={file}
        onPick={setFile}
        hidden
        label={`Upload ${kind === 'sop' ? 'an SOP' : 'a recommendation letter'}`}
      />
      <WField
        label="Title (required)"
        placeholder={kind === 'sop' ? 'SOP — general' : 'LOR — Prof. Name'}
        value={title}
        onChange={(event) => setTitle(event.target.value)}
      />
      {file && title.trim() && (
        <AddAnother
          busy={add.isPending}
          label="Add this and another"
          onClick={() => void submit().catch(() => undefined)}
        />
      )}
      {add.error && <Notice tone="danger">{add.error.message}</Notice>}
    </StepFrame>
  )
}

const JOB_TYPES = [
  { value: 'job', label: 'Job' },
  { value: 'internship', label: 'Internship' },
]

/** One job, internship or project, with its own attachment. */
function EntryForm({
  profile,
  nav,
  kind,
  start,
  list,
  onSaved,
}: StepProps & {
  kind: 'experience' | 'project'
  start: Experience | undefined
  list: ReactNode
  onSaved: () => void
}) {
  const queries = useQueryClient()
  const project = kind === 'project'
  const [id, setId] = useState(start?.id)
  const item = profile.experiences.find((e) => e.id === id)
  const form = useDraft({
    employment_type: item?.employment_type ?? '',
    role: text(item?.role),
    organisation: text(item?.organisation),
    start_date: text(item?.start_date),
    end_date: text(item?.end_date),
    title: text(item?.title),
    link: item?.links[0] ?? '',
    description: text(item?.description),
    readme: text(item?.readme),
  })
  const { draft } = form
  const heading = project ? draft.title.trim() : draft.role.trim() || draft.organisation.trim()

  const body = () =>
    asInput({
      kind,
      title: heading || (project ? 'Project' : 'Experience'),
      employment_type: project ? '' : draft.employment_type,
      organisation: draft.organisation,
      role: draft.role,
      start_date: draft.start_date,
      end_date: draft.end_date,
      description: draft.description,
      outcomes: text(item?.outcomes),
      readme: draft.readme,
      links: [...(draft.link ? [normalizeUrl(draft.link) ?? draft.link.trim()] : []), ...(item?.links.slice(1) ?? [])],
    })

  async function persist(): Promise<string> {
    if (id) {
      const next = await call(
        api.PUT('/api/profile/experience/{item_id}', { params: { path: { item_id: id } }, body: body() }),
      )
      queries.setQueryData(profileKey, next)
      return id
    }
    const before = new Set(profile.experiences.map((e) => e.id))
    const next = await call(api.POST('/api/profile/experience', { body: body() }))
    queries.setQueryData(profileKey, next)
    const made = next.experiences.find((e) => !before.has(e.id))
    if (!made) throw new Error('Could not start the record.')
    setId(made.id)
    return made.id
  }
  function validate() {
    if (!heading) {
      throw new Error(project ? 'Give the project a name.' : 'Enter a role or an organisation for this entry.')
    }
    if (!project && !draft.employment_type) {
      throw new Error('Choose whether this is a job or an internship.')
    }
    if (project && !draft.description.trim()) throw new Error('Add a short description of the project.')
    if (draft.link && normalizeUrl(draft.link) === null) {
      throw new Error('The link does not look like a web address. Use something like github.com/you/project.')
    }
    if (draft.start_date && draft.end_date && draft.end_date < draft.start_date) {
      throw new Error('The end date is before the start date.')
    }
  }
  const save = useMutation({
    mutationFn: async () => {
      validate()
      return persist()
    },
  })

  async function readmeFile(chosen: File | undefined) {
    if (!chosen) return
    const content = await chosen.text()
    form.set({ readme: content.slice(0, 4000) })
  }

  return (
    <StepFrame
      title={project ? 'Projects' : 'Work experience'}
      note={
        project
          ? 'Add each project with a short description. Link GitHub or a portfolio; a README and attachments are optional.'
          : 'Add each job or internship, with its offer or completion letter.'
      }
      nav={nav}
      dirty={form.dirty}
      saving={save.isPending}
      onSave={() => save.mutateAsync().then(form.accept)}
    >
      {list}
      <DropZone
        profile={profile}
        slot={id ? `experience:${id}` : null}
        ensure={() => persist().then((made) => `experience:${made}`)}
        label={project ? 'Upload a project report' : 'Upload offer or completion letter'}
      />
      <OrType />
      {project ? (
        <div className="space-y-3">
          <Fields>
            <WField
              label="Project"
              placeholder="Name"
              value={draft.title}
              onChange={(event) => form.set({ title: event.target.value })}
            />
            <WField
              label="Link"
              inputMode="url"
              placeholder="github.com/you/project"
              value={draft.link}
              onChange={(event) => form.set({ link: event.target.value })}
              onBlur={() => {
                const full = normalizeUrl(draft.link)
                if (full && full !== draft.link) form.set({ link: full })
              }}
            />
          </Fields>
          <div className="space-y-1.5">
            <label htmlFor="project-description" className="block text-xs text-text-muted">
              Description
            </label>
            <textarea
              id="project-description"
              className={areaClass}
              placeholder="What it does, what you built and what you used."
              value={draft.description}
              onChange={(event) => form.set({ description: event.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-3">
              <label htmlFor="project-readme" className="block text-xs text-text-muted">
                README (optional)
              </label>
              <label className="cursor-pointer text-[11px] font-medium text-accent">
                Add a README file
                <input
                  type="file"
                  hidden
                  accept=".md,.markdown,.txt,text/markdown,text/plain"
                  onChange={(event) => {
                    void readmeFile(event.target.files?.[0])
                    event.target.value = ''
                  }}
                />
              </label>
            </div>
            <textarea
              id="project-readme"
              className={areaClass}
              placeholder="Paste the README text, or add the file."
              value={draft.readme}
              onChange={(event) => form.set({ readme: event.target.value })}
            />
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <Fields>
            <Dropdown
              label="Type"
              placeholder="Job or internship"
              value={draft.employment_type}
              options={JOB_TYPES}
              onChange={(value) => form.set({ employment_type: value })}
            />
            <WField
              label="Role"
              placeholder="Software Engineer"
              value={draft.role}
              onChange={(event) => form.set({ role: event.target.value })}
            />
            <WField
              className="sm:col-span-2"
              label="Organisation"
              placeholder="Company"
              value={draft.organisation}
              onChange={(event) => form.set({ organisation: event.target.value })}
            />
            <WField
              label="From"
              type="date"
              value={draft.start_date}
              onChange={(event) => form.set({ start_date: event.target.value })}
            />
            <WField
              label="To"
              type="date"
              value={draft.end_date}
              onChange={(event) => form.set({ end_date: event.target.value })}
            />
          </Fields>
        </div>
      )}
      {form.dirty && (
        <AddAnother
          busy={save.isPending}
          label={project ? 'Save and add another project' : 'Save and add another'}
          onClick={() => save.mutateAsync().then(onSaved)}
        />
      )}
      {save.error && <Notice tone="danger">{save.error.message}</Notice>}
    </StepFrame>
  )
}

export function EntryStep({ profile, nav, kind }: StepProps & { kind: 'experience' | 'project' }) {
  const [editing, setEditing] = useState<string | null>(null)
  const [round, setRound] = useState(0)
  const items = profile.experiences.filter((e) => e.kind === kind)
  const remove = useProfileChange((id: string) =>
    call(api.DELETE('/api/profile/experience/{item_id}', { params: { path: { item_id: id } } })),
  )
  const list = items.length > 0 && (
    <ul className="space-y-2" aria-label={kind === 'project' ? 'Added projects' : 'Added experience'}>
      {items.map((e) => (
        <EntryRow
          key={e.id}
          title={e.title}
          detail={
            kind === 'project'
              ? (e.links[0] ?? undefined)
              : [e.employment_type === 'internship' ? 'Internship' : e.employment_type === 'job' ? 'Job' : null, e.organisation, e.start_date]
                  .filter(Boolean)
                  .join(' · ')
          }
          active={editing === e.id}
          onEdit={() => setEditing(e.id)}
          onRemove={() => {
            if (!window.confirm(`Remove "${e.title}"? Its files move to "other".`)) return
            if (editing === e.id) setEditing(null)
            remove.mutate(e.id)
          }}
        />
      ))}
    </ul>
  )
  return (
    <EntryForm
      key={`${editing ?? 'new'}-${round}`}
      profile={profile}
      nav={nav}
      kind={kind}
      start={items.find((e) => e.id === editing)}
      list={list}
      onSaved={() => {
        setEditing(null)
        setRound(round + 1)
      }}
    />
  )
}

export function PreferencesStep({ nav }: { nav: Nav }) {
  const { preferences } = useAccount()
  const update = useUpdateMe()
  const queries = useQueryClient()
  const intake = (country: 'us' | 'de') => ({
    term: preferences.intake?.[country]?.term ?? '',
    year: text(preferences.intake?.[country]?.year),
  })
  const form = useDraft({
    countries: preferences.countries ?? [],
    study_field: text(preferences.study_field),
    budget_amount: text(preferences.budget_amount),
    budget_currency: preferences.budget_currency ?? 'INR',
    intake: { de: intake('de'), us: intake('us') },
  })
  const { draft } = form
  const thisYear = new Date().getFullYear()

  async function save() {
    const chosen = Object.fromEntries(
      Object.entries(draft.intake).map(([country, { term, year }]) => [
        country,
        term && year ? { term, year: Number(year) } : null,
      ]),
    )
    const change: MeUpdate = asInput({
      ...draft,
      intake: chosen,
      study_field: draft.study_field || null,
      budget_amount: draft.budget_amount ? Number(draft.budget_amount) : null,
    })
    await update.mutateAsync(change)
    form.accept()
    void queries.invalidateQueries({ queryKey: profileKey })
  }

  const intakeFields = (country: 'us' | 'de', label: string) => {
    const value = draft.intake[country]
    const set = (patch: Partial<typeof value>) =>
      form.set({ intake: { ...draft.intake, [country]: { ...value, ...patch } } })
    const years = [...new Set([...[0, 1, 2, 3].map((n) => String(thisYear + n)), value.year])]
      .filter(Boolean)
      .sort()
    return (
      <div className="min-w-0 space-y-1.5">
        <span className="block text-xs text-text-muted">{label}</span>
        <div className="flex gap-2">
          <Dropdown
            hideLabel
            className="flex-1"
            label={`${label} term`}
            placeholder="Term"
            value={value.term}
            options={[{ value: '', label: 'Not set' }, ...TERMS.map((t) => ({ value: t, label: termName(t) }))]}
            onChange={(term) => set({ term: term as typeof value.term })}
          />
          <Dropdown
            hideLabel
            className="flex-1"
            label={`${label} year`}
            placeholder="Year"
            value={value.year}
            options={[{ value: '', label: 'Not set' }, ...years.map((y) => ({ value: y, label: y }))]}
            onChange={(year) => set({ year })}
          />
        </div>
      </div>
    )
  }

  return (
    <StepFrame
      title="What you’re aiming for"
      note="This decides which deadlines matter and how timelines are built. Change it any time."
      nav={nav}
      dirty={form.dirty}
      saving={update.isPending}
      error={update.error}
      onSave={save}
      finishLabel="Go to dashboard"
    >
      <fieldset className="space-y-1.5">
        <legend className="text-xs text-text-muted">Countries</legend>
        <div className="flex flex-wrap gap-2">
          {COUNTRIES.map(({ code, name }) => {
            const on = draft.countries.includes(code)
            return (
              <button
                key={code}
                type="button"
                aria-pressed={on}
                onClick={() =>
                  form.set({
                    countries: on
                      ? draft.countries.filter((c) => c !== code)
                      : [...draft.countries, code],
                  })
                }
                className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-[13px] ${
                  on ? 'border-text bg-text font-medium text-surface' : 'border-border-strong bg-surface'
                }`}
              >
                {on && <Check aria-hidden className="size-3.5" />}
                {name}
              </button>
            )
          })}
        </div>
      </fieldset>
      <Fields>
        <WField
          label="Field"
          placeholder="Computer Science"
          value={draft.study_field}
          onChange={(event) => form.set({ study_field: event.target.value })}
        />
        <div />
        {intakeFields('us', 'US intake')}
        {intakeFields('de', 'Germany intake')}
      </Fields>
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <WField
          label="Budget"
          inputMode="numeric"
          pattern="[0-9]*"
          placeholder="4500000"
          value={draft.budget_amount}
          onChange={(event) => form.set({ budget_amount: event.target.value })}
        />
        <Dropdown
          label="Currency"
          className="w-24"
          value={draft.budget_currency}
          options={['INR', 'USD', 'EUR'].map((c) => ({ value: c, label: c }))}
          onChange={(currency) =>
            form.set({ budget_currency: currency as typeof draft.budget_currency })
          }
        />
      </div>
    </StepFrame>
  )
}
