// The 10th and 12th standard: details, subject rows and the percentage rule.
import { Plus } from 'lucide-react'
import { Documents } from '../../components/profile/Documents'
import { Figure, Flags, Source } from '../../components/profile/Source'
import { Checkbox, Form, grid, RemoveButton, Select, useDraft } from '../../components/form'
import { Button, Card, Field } from '../../components/ui'
import { api, call } from '../../lib/api'
import {
  asInput,
  text,
  twoPlaces,
  useProfileChange,
  type Level,
  type Profile,
} from '../../lib/profile'

export const number = { inputMode: 'decimal', pattern: '[0-9]*\\.?[0-9]*' } as const
export const year = { inputMode: 'numeric', pattern: '[0-9]{4}' } as const

interface Row {
  id?: string
  code: string
  name: string
  marks: string
  maximum: string
  grade: string
  counts: boolean
}

const blank: Row = {
  code: '',
  name: '',
  marks: '',
  maximum: '100',
  grade: '',
  counts: true,
}

export function SchoolSection({ profile, level }: { profile: Profile; level: Level }) {
  const record = profile.educations.find((e) => e.level === level)
  const title = level === 'school10' ? '10th standard' : '12th standard'
  const form = useDraft({
    board: text(record?.board),
    institution: text(record?.institution),
    stream: text(record?.stream),
    end_year: text(record?.end_year),
    percentage_rule: record?.percentage_rule ?? 'all',
    best_n: text(record?.best_n),
    printed_percentage: text(record?.printed_percentage),
    subjects: (record?.subjects ?? []).map(
      (s): Row => ({
        id: s.id,
        code: text(s.code),
        name: text(s.name),
        marks: text(s.marks),
        maximum: text(s.maximum),
        grade: text(s.grade),
        counts: s.counts,
      }),
    ),
  })
  const save = useProfileChange(() =>
    call(
      api.PUT('/api/profile/education/{level}', {
        params: { path: { level } },
        body: asInput(form.draft),
      }),
    ),
  )
  const { draft } = form
  const rows = draft.subjects
  const change = (index: number, patch: Partial<Row>) =>
    form.set({ subjects: rows.map((row, i) => (i === index ? { ...row, ...patch } : row)) })

  const field = (
    name: 'board' | 'institution' | 'stream' | 'end_year' | 'printed_percentage',
    label: string,
    props = {},
  ) => (
    <div>
      <Field
        label={label}
        value={draft[name]}
        onChange={(event) => form.set({ [name]: event.target.value })}
        {...props}
      />
      <Source profile={profile} type="education" id={record?.id} field={name} />
    </div>
  )

  return (
    <Card title={title}>
      <Documents profile={profile} slot={level} title="Marksheet" />
      <Form
        draft={form}
        onSave={() => save.mutate(undefined, { onSuccess: form.accept })}
        saving={save.isPending}
        saved={save.isSuccess}
        error={save.error}
      >
        <div className={grid}>
          {field('board', 'Board')}
          {field('institution', 'School or college')}
          {level === 'school12' && field('stream', 'Stream')}
          {field('end_year', 'Year of passing', year)}
        </div>

        <h3 className="text-sm font-semibold">Subjects</h3>
        <ul className="space-y-3">
          {rows.map((row, index) => (
            <li key={row.id ?? index} className="space-y-2 rounded-lg border border-border p-3">
              <div className="flex items-end gap-2">
                <div className="min-w-0 flex-1">
                  <Field
                    label="Subject"
                    required
                    value={row.name}
                    onChange={(event) => change(index, { name: event.target.value })}
                  />
                </div>
                <RemoveButton
                  label={`Remove ${row.name || 'subject'}`}
                  onClick={() => form.set({ subjects: rows.filter((_, i) => i !== index) })}
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <Field
                  label="Marks"
                  {...number}
                  value={row.marks}
                  onChange={(event) => change(index, { marks: event.target.value })}
                />
                <Field
                  label="Out of"
                  {...number}
                  value={row.maximum}
                  onChange={(event) => change(index, { maximum: event.target.value })}
                />
                <Field
                  label="Grade"
                  value={row.grade}
                  onChange={(event) => change(index, { grade: event.target.value })}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                {draft.percentage_rule !== 'all' && (
                  <Checkbox
                    label="Counts towards percentage"
                    checked={row.counts}
                    onChange={(counts) => change(index, { counts })}
                  />
                )}
                <Source profile={profile} type="subject" id={row.id} />
              </div>
            </li>
          ))}
        </ul>
        <Button variant="secondary" onClick={() => form.set({ subjects: [...rows, blank] })}>
          <Plus aria-hidden className="size-4" />
          Add subject
        </Button>

        <div className={grid}>
          <Select
            label="Percentage rule"
            value={draft.percentage_rule}
            onChange={(event) =>
              form.set({ percentage_rule: event.target.value as typeof draft.percentage_rule })
            }
          >
            <option value="all">All subjects</option>
            <option value="marked">Only ticked subjects</option>
            <option value="best_of">Best of the ticked subjects</option>
          </Select>
          {draft.percentage_rule === 'best_of' && (
            <Field
              label="How many count"
              inputMode="numeric"
              pattern="[0-9]+"
              value={draft.best_n}
              onChange={(event) => form.set({ best_n: event.target.value })}
            />
          )}
          {field('printed_percentage', 'Percentage printed on the marksheet', number)}
        </div>
        <Source profile={profile} type="education" id={record?.id} pending />
      </Form>

      {record && (
        <div className="space-y-2 rounded-lg border border-border p-3">
          <Figure
            label="Computed percentage"
            value={record.percentage?.value ? `${twoPlaces(record.percentage.value)}%` : null}
          />
          <Figure
            label="Printed percentage"
            value={
              record.printed_percentage ? `${twoPlaces(record.printed_percentage)}%` : null
            }
          />
          <Flags calc={record.percentage} />
        </div>
      )}
    </Card>
  )
}
