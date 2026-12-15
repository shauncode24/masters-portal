// The 10th and 12th standard: the result first, then details, subjects and the file.
import { Eye, FileText } from 'lucide-react'
import { FillPanel } from '../../components/profile/Documents'
import { Flags, Source } from '../../components/profile/Source'
import { useViewer } from '../../components/profile/viewerContext'
import { Form, RemoveButton, useDraft } from '../../components/form'
import { Progress } from '../../components/layout'
import { AddButton, Cell, Panel, RowField, Segmented, StatTile } from '../../components/rows'
import { api, call } from '../../lib/api'
import {
  asInput,
  text,
  twoPlaces,
  useProfileChange,
  type Level,
  type Profile,
} from '../../lib/profile'

export const number = {
  inputMode: 'decimal',
  pattern: '[0-9]*\\.?[0-9]*',
} as const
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
  const open = useViewer()
  const record = profile.educations.find((e) => e.level === level)
  const title = level === 'school10' ? '10th standard' : '12th standard'
  const file = profile.documents.find((d) => d.slot === level && !d.superseded)
  const form = useDraft({
    board: text(record?.board),
    institution: text(record?.institution),
    stream: text(record?.stream),
    end_year: text(record?.end_year),
    percentage_rule: record?.percentage_rule ?? 'all',
    best_n: text(record?.best_n),
    printed_percentage: text(record?.printed_percentage),
    subjects: (record?.subjects ?? []).map((s): Row => ({
      id: s.id,
      code: text(s.code),
      name: text(s.name),
      marks: text(s.marks),
      maximum: text(s.maximum),
      grade: text(s.grade),
      counts: s.counts,
    })),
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
    form.set({
      subjects: rows.map((row, i) => (i === index ? { ...row, ...patch } : row)),
    })

  const field = (
    name: 'board' | 'institution' | 'stream' | 'end_year' | 'printed_percentage',
    label: string,
    props = {},
  ) => (
    <RowField
      label={label}
      value={draft[name]}
      onChange={(event) => form.set({ [name]: event.target.value })}
      hint={<Source profile={profile} type="education" id={record?.id} field={name} />}
      {...props}
    />
  )

  // Columns of the subject table once the card is wide enough; stacked below that.
  const columns =
    '@xl:grid-cols-[3.5rem_minmax(0,1fr)_5.5rem_5.5rem_5rem_7rem_2.75rem] @xl:items-center'
  const mismatch = record?.percentage?.flags.some((f) => f.code === 'percentage_mismatch')
  const computed = record?.percentage?.value
  const verdict = !record?.printed_percentage || !computed ? '—' : mismatch ? 'Differs' : 'Matches'

  return (
    <Form
      draft={form}
      onSave={() => save.mutate(undefined, { onSuccess: form.accept })}
      saving={save.isPending}
      saved={save.isSuccess}
      error={save.error}
    >
      <div className="space-y-5">
        <FillPanel
          profile={profile}
          slot={level}
          title={`your ${title} marksheet`}
          note="Upload it and the board, year, marks and subjects are read for you. Check them, then save."
        />

        <Panel
          title="Result"
          note="Worked out from the subject marks below, then checked against the printed figure."
          action={
            file && (
              <button
                type="button"
                onClick={() => open({ documentId: file.id, page: 1 })}
                className="inline-flex min-h-9 max-w-48 items-center gap-2 rounded-md border border-border-strong bg-surface px-3 text-[13px]"
              >
                <FileText aria-hidden className="size-4 shrink-0 text-text-muted" />
                <span className="truncate">{file.filename}</span>
                <Eye aria-hidden className="size-4 shrink-0 text-text-muted" />
                <span className="sr-only">Open beside the form</span>
              </button>
            )
          }
        >
          <div className="grid gap-3 py-2 sm:grid-cols-3">
            <StatTile
              label="Computed"
              value={computed ? `${twoPlaces(computed)}%` : '—'}
              note={computed ? undefined : 'Not available yet'}
            >
              {computed && <Progress value={Math.min(100, Number(computed))} />}
            </StatTile>
            <StatTile
              label="Printed on the marksheet"
              value={record?.printed_percentage ? `${twoPlaces(record.printed_percentage)}%` : '—'}
              note={record?.printed_percentage ? undefined : 'Not entered'}
            />
            <StatTile
              label="Check"
              value={
                <span
                  className={`text-2xl ${mismatch ? 'text-warning' : verdict === '—' ? '' : 'text-success'}`}
                >
                  {verdict}
                </span>
              }
              note={verdict === '—' ? 'Needs both figures' : undefined}
            />
          </div>
          <Flags calc={record?.percentage} />
        </Panel>

        <Panel title="Details" collapsible>
          {field('board', 'Board')}
          {field('institution', 'School or college')}
          {level === 'school12' && field('stream', 'Stream')}
          {field('end_year', 'Year of passing', year)}
          {field('printed_percentage', 'Percentage printed on the marksheet', number)}
        </Panel>

        <Panel title="Subjects" note="Pick which marks count towards the percentage." collapsible>
          <div className="space-y-2 py-1">
            <Segmented
              label="Percentage rule"
              value={draft.percentage_rule}
              onChange={(percentage_rule) => form.set({ percentage_rule })}
              options={[
                { value: 'all', label: 'All subjects' },
                { value: 'marked', label: 'Only ticked' },
                { value: 'best_of', label: 'Best of ticked' },
              ]}
            />
            {draft.percentage_rule === 'best_of' && (
              <div className="border-t border-border">
                <RowField
                  label="How many count"
                  inputMode="numeric"
                  pattern="[0-9]+"
                  value={draft.best_n}
                  onChange={(event) => form.set({ best_n: event.target.value })}
                />
              </div>
            )}

            <div className="@container">
              <h3 className="sr-only">Subjects</h3>
              <div
                aria-hidden
                className={`hidden gap-2 border-y border-border px-1 py-2 text-xs text-text-muted @xl:grid ${columns}`}
              >
                {['Counted', 'Subject', 'Marks', 'Max', 'Grade', 'Source'].map((name, index) => (
                  <span key={name} className={index === 2 || index === 3 ? 'text-right' : ''}>
                    {name}
                  </span>
                ))}
              </div>
              <ul>
                {rows.map((row, index) => (
                  <li
                    key={row.id ?? index}
                    className={`grid grid-cols-3 gap-2 border-b border-border py-2 @xl:px-1 @xl:py-1 ${columns}`}
                  >
                    {draft.percentage_rule === 'all' ? (
                      <span className="order-1 self-center text-sm @xl:order-none">
                        <span className="text-text-muted @xl:sr-only">Counted: </span>
                        Yes
                      </span>
                    ) : (
                      <label className="order-1 flex min-h-11 items-center gap-2 text-sm @xl:order-none">
                        <input
                          type="checkbox"
                          aria-label="Counted"
                          checked={row.counts}
                          onChange={(event) => change(index, { counts: event.target.checked })}
                          className="size-5 accent-[var(--accent)]"
                        />
                        <span className="text-text-muted @xl:sr-only">Counted</span>
                      </label>
                    )}
                    <div className="col-span-3 min-w-0 @xl:col-span-1">
                      <Cell
                        label="Subject"
                        required
                        value={row.name}
                        onChange={(name) => change(index, { name })}
                      />
                    </div>
                    <Cell
                      label="Marks"
                      align
                      {...number}
                      value={row.marks}
                      onChange={(marks) => change(index, { marks })}
                    />
                    <Cell
                      label="Out of"
                      align
                      {...number}
                      value={row.maximum}
                      onChange={(maximum) => change(index, { maximum })}
                    />
                    <Cell
                      label="Grade"
                      value={row.grade}
                      onChange={(grade) => change(index, { grade })}
                    />
                    <div className="order-2 col-span-2 min-w-0 self-center @xl:order-none @xl:col-span-1">
                      <Source profile={profile} type="subject" id={row.id} compact />
                    </div>
                    <div className="order-2 justify-self-end @xl:order-none">
                      <RemoveButton
                        label={`Remove ${row.name || 'subject'}`}
                        onClick={() =>
                          form.set({
                            subjects: rows.filter((_, i) => i !== index),
                          })
                        }
                      />
                    </div>
                  </li>
                ))}
              </ul>
              <AddButton onClick={() => form.set({ subjects: [...rows, blank] })}>
                Add subject
              </AddButton>
            </div>
            <Source profile={profile} type="education" id={record?.id} pending />
          </div>
        </Panel>
      </div>
    </Form>
  )
}
