// The eleven steps of the setup wizard. Each reads and writes through the same API calls as the
// profile tabs, so nothing here has a rule of its own.
import { Check, LoaderCircle, Upload } from 'lucide-react'
import { useState } from 'react'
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
  type Level,
  type Profile,
  type Semester,
} from '../../lib/profile'
import { useQueryClient } from '@tanstack/react-query'
import {
  DropZone,
  Extracted,
  Fields,
  OrType,
  StepFrame,
  WField,
  WSelect,
  wizardControl,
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
      <div className="space-y-4">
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
              className={`flex min-h-[76px] flex-col justify-between rounded-lg border px-3 py-3 text-left ${
                started ? 'border-border bg-surface' : 'border-dashed border-border-strong'
              } ${chosen === n ? 'ring-1 ring-accent' : ''}`}
            >
              <span className="text-xs font-medium">Semester {n}</span>
              <span className="flex items-center gap-1.5 text-[11px] text-text-muted">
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

export function TestsStep({ profile, nav }: StepProps) {
  const queries = useQueryClient()
  const test = profile.tests[profile.tests.length - 1]
  const form = useDraft({
    name: text(test?.name),
    test_date: text(test?.test_date),
    score: text(test?.score),
  })

  /** The attempt being filled in; created the first time something needs it. */
  async function ensureTest(): Promise<string> {
    if (test) return test.id
    const before = new Set(profile.tests.map((t) => t.id))
    const next = await call(
      api.POST('/api/profile/tests', {
        body: asInput({ name: form.draft.name.trim() || 'Test', sections: [] }),
      }),
    )
    queries.setQueryData(profileKey, next)
    const made = next.tests.find((t) => !before.has(t.id))
    if (!made) throw new Error('Could not start the test record.')
    return made.id
  }

  const save = useProfileChange(async () => {
    const id = await ensureTest()
    const current = (test?.id === id ? test : undefined) ?? profile.tests.find((t) => t.id === id)
    return call(
      api.PUT('/api/profile/tests/{test_id}', {
        params: { path: { test_id: id } },
        body: asInput({
          name: form.draft.name.trim() || current?.name || 'Test',
          test_date: form.draft.test_date,
          expiry_date: text(current?.expiry_date),
          score: form.draft.score,
          sections: (current?.sections ?? []).map((s) => ({ name: s.name, score: text(s.score) })),
          use_score: current?.use_score ?? true,
        }),
      }),
    )
  })
  const note = (name: string) => <Extracted profile={profile} type="test" id={test?.id} field={name} />

  return (
    <StepFrame
      title="Tests"
      note="IELTS, TOEFL, GRE, DMAT or any other. Add every attempt; you choose which score to use."
      nav={nav}
      dirty={form.dirty}
      saving={save.isPending}
      onSave={() => save.mutateAsync().then(form.accept)}
    >
      <DropZone
        profile={profile}
        slot={test ? `test:${test.id}` : null}
        ensure={() => ensureTest().then((id) => `test:${id}`)}
        label="Upload a score report"
      />
      <OrType />
      <Fields>
        <WField
          label="Test"
          placeholder="GRE General"
          list="wizard-tests"
          value={form.draft.name}
          onChange={(event) => form.set({ name: event.target.value })}
          note={note('name')}
        />
        <WField
          label="Date"
          type="date"
          value={form.draft.test_date}
          onChange={(event) => form.set({ test_date: event.target.value })}
          note={note('test_date')}
        />
        <WField
          label="Overall score"
          {...number}
          value={form.draft.score}
          onChange={(event) => form.set({ score: event.target.value })}
          note={note('score')}
        />
      </Fields>
      <datalist id="wizard-tests">
        {['IELTS', 'TOEFL', 'GRE', 'DMAT'].map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      <p className="text-[11px] text-text-muted">More attempts can be added on the Tests tab.</p>
    </StepFrame>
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

export function LettersStep({ profile, nav }: StepProps) {
  const [kind, setKind] = useState<'sop' | 'lor'>('sop')
  const [title, setTitle] = useState('')
  const docs = profile.documents.filter((d) => d.slot === kind && !d.superseded)
  const latest = docs[docs.length - 1]
  const rename = useProfileChange(() =>
    call(
      api.PATCH('/api/documents/{document_id}', {
        params: { path: { document_id: latest!.id } },
        body: asInput({ title: title.trim() }),
      }),
    ),
  )
  const dirty = title.trim() !== '' && title.trim() !== latest?.title
  return (
    <StepFrame
      title="SOPs and recommendation letters"
      note="Stored only. Give each a title; link it to applications later."
      nav={nav}
      dirty={dirty}
      saving={rename.isPending}
      onSave={async () => {
        if (!latest) throw new Error('Upload the file first, then give it a title.')
        await rename.mutateAsync()
        setTitle('')
      }}
    >
      <div role="group" aria-label="Kind of document" className="inline-flex rounded-md border border-border-strong p-0.5 text-[12px]">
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
            onClick={() => {
              setKind(value)
              setTitle('')
            }}
            className={`h-7 rounded px-3 font-medium ${
              kind === value ? 'bg-text text-surface' : 'text-text-muted'
            }`}
          >
            {name}
          </button>
        ))}
      </div>
      <DropZone profile={profile} slot={kind} label="Upload SOP or LOR" />
      <OrType />
      <WField
        label="Title"
        placeholder={kind === 'sop' ? 'SOP — general' : 'LOR — Prof. Name'}
        value={title}
        onChange={(event) => setTitle(event.target.value)}
      />
    </StepFrame>
  )
}

/** Work experience (kind experience) or a project (kind project). */
export function EntryStep({
  profile,
  nav,
  kind,
}: StepProps & { kind: 'experience' | 'project' }) {
  const queries = useQueryClient()
  const project = kind === 'project'
  const item = profile.experiences.find((e) => e.kind === kind)
  const form = useDraft({
    role: text(item?.role),
    organisation: text(item?.organisation),
    start_date: text(item?.start_date),
    end_date: text(item?.end_date),
    title: text(item?.title),
    link: item?.links[0] ?? '',
  })
  const { draft } = form
  const heading = project ? draft.title.trim() : draft.role.trim() || draft.organisation.trim()

  const body = () =>
    asInput({
      kind,
      title: heading || (project ? 'Project' : 'Experience'),
      organisation: draft.organisation,
      role: draft.role,
      start_date: draft.start_date,
      end_date: draft.end_date,
      description: text(item?.description),
      outcomes: text(item?.outcomes),
      links: [...(draft.link ? [draft.link.trim()] : []), ...(item?.links.slice(1) ?? [])],
    })

  const save = useProfileChange(() =>
    call(
      item
        ? api.PUT('/api/profile/experience/{item_id}', {
            params: { path: { item_id: item.id } },
            body: body(),
          })
        : api.POST('/api/profile/experience', { body: body() }),
    ),
  )

  async function ensureItem(): Promise<string> {
    if (item) return item.id
    const before = new Set(profile.experiences.map((e) => e.id))
    const next = await call(api.POST('/api/profile/experience', { body: body() }))
    queries.setQueryData(profileKey, next)
    const made = next.experiences.find((e) => !before.has(e.id))
    if (!made) throw new Error('Could not start the record.')
    return made.id
  }

  return (
    <StepFrame
      title={project ? 'Projects' : 'Work experience'}
      note={
        project
          ? 'Link GitHub or a portfolio; attachments are optional.'
          : 'Roles, dates and what came of them.'
      }
      nav={nav}
      dirty={form.dirty && heading !== ''}
      saving={save.isPending}
      onSave={() => save.mutateAsync().then(form.accept)}
      finishLabel="Continue"
    >
      <DropZone
        profile={profile}
        slot={item ? `experience:${item.id}` : null}
        ensure={() => ensureItem().then((id) => `experience:${id}`)}
        label={project ? 'Upload a project report' : 'Upload offer or experience letter'}
      />
      <OrType />
      {project ? (
        <Fields>
          <WField
            label="Project"
            placeholder="Name"
            value={draft.title}
            onChange={(event) => form.set({ title: event.target.value })}
          />
          <WField
            label="Link"
            type="url"
            placeholder="https://github.com/…"
            value={draft.link}
            onChange={(event) => form.set({ link: event.target.value })}
          />
        </Fields>
      ) : (
        <div className="space-y-4">
          <Fields>
            <WField
              label="Role"
              placeholder="Software Engineer"
              value={draft.role}
              onChange={(event) => form.set({ role: event.target.value })}
            />
            <WField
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
      <p className="text-[11px] text-text-muted">
        More can be added on the {project ? 'Projects' : 'Experience'} tab.
      </p>
    </StepFrame>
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
          <select
            aria-label={`${label} term`}
            required={Boolean(value.year)}
            value={value.term}
            onChange={(event) => set({ term: event.target.value as typeof value.term })}
            className={wizardControl}
          >
            <option value="">Term</option>
            {TERMS.map((term) => (
              <option key={term} value={term}>
                {termName(term)}
              </option>
            ))}
          </select>
          <select
            aria-label={`${label} year`}
            required={Boolean(value.term)}
            value={value.year}
            onChange={(event) => set({ year: event.target.value })}
            className={wizardControl}
          >
            <option value="">Year</option>
            {years.map((year) => (
              <option key={year}>{year}</option>
            ))}
          </select>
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
        <WSelect
          label="Currency"
          value={draft.budget_currency}
          onChange={(event) =>
            form.set({ budget_currency: event.target.value as typeof draft.budget_currency })
          }
        >
          {['INR', 'USD', 'EUR'].map((currency) => (
            <option key={currency}>{currency}</option>
          ))}
        </WSelect>
      </div>
    </StepFrame>
  )
}
