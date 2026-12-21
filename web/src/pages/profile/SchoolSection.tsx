// The 10th and 12th standard: the result first, then details, subjects and the file.
import { Eye, FileText, TriangleAlert } from 'lucide-react'
import { FillPanel, Reading } from '../../components/profile/Documents'
import { Flags } from '../../components/profile/Source'
import { useViewer } from '../../components/profile/viewerContext'
import { Form, RemoveButton, useDraft } from '../../components/form'
import { Progress } from '../../components/layout'
import { AddButton, Panel, QuietCell, RowField, Segmented, StatTile } from '../../components/rows'
import { api, call } from '../../lib/api'
import {
  asInput,
  text,
  threePlaces,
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
  // Closing a warning says the figures have been looked at, so what was read counts as checked.
  // Without this the tab would go on asking for a look.
  const confirm = useProfileChange(async () => {
    const waiting = profile.provenance.filter(
      (p) => p.source === 'extracted' && !p.confirmed && [record, ...(record?.subjects ?? [])].some((r) => r?.id === p.record_id),
    )
    const records = new Map(waiting.map((p) => [p.record_id, p.record_type]))
    let latest = profile
    for (const [record_id, record_type] of records) {
      latest = await call(api.POST('/api/profile/confirm', { body: asInput({ record_type, record_id }) }))
    }
    return latest
  })
  const { draft } = form
  const rows = draft.subjects
  const change = (index: number, patch: Partial<Row>) =>
    form.set({
      subjects: rows.map((row, i) => (i === index ? { ...row, ...patch } : row)),
    })

  const field = (
    name: 'board' | 'institution' | 'stream' | 'end_year',
    label: string,
    props = {},
  ) => (
    <RowField
      label={label}
      value={draft[name]}
      onChange={(event) => form.set({ [name]: event.target.value })}
      {...props}
    />
  )

  // Columns of the subject table once the card is wide enough; stacked below that.
  // The Counted column only matters when some subjects are left out.
  const counted = draft.percentage_rule !== 'all'
  const columns = counted
    ? '@xl:grid-cols-[3.5rem_minmax(0,1fr)_5.5rem_5.5rem_5rem_4.5rem] @xl:items-center'
    : '@xl:grid-cols-[minmax(0,1fr)_5.5rem_5.5rem_5rem_4.5rem] @xl:items-center'
  const flagged = (id: string | undefined) =>
    Boolean(
      id &&
        profile.provenance.some(
          (p) => p.record_type === 'subject' && p.record_id === id && !p.valid,
        ),
    )
  const cell = (
    index: number,
    name: 'name' | 'marks' | 'maximum' | 'grade',
    label: string,
    props = {},
  ) => (
    <QuietCell
      label={label}
      value={rows[index][name]}
      onChange={(value) => change(index, { [name]: value })}
      {...props}
    />
  )
  const mismatch = record?.percentage?.flags.some((f) => f.code === 'percentage_mismatch')
  const computed = record?.percentage?.value
  const verdict = !record?.printed_percentage || !computed ? '—' : mismatch ? 'Differs' : 'Matches'

  const fill = (
    <FillPanel
      profile={profile}
      slot={level}
      title={`your ${title} marksheet`}
      note="Upload it and the board, year, marks and subjects are read for you. Check them, then save."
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
      <div className="space-y-5">
        {/* First while there is nothing to read; once a file is there, the result leads. */}
        {!file && fill}

        {/* Nothing to show a result of until there is a file or a figure. */}
        {(file || computed || record?.printed_percentage) && (
        <Panel
          title="Result"
          note="Worked out from the subject marks below, then checked against the printed figure."
          action={
            file && (
              <button
                type="button"
                onClick={() => open({ documentId: file.id, page: 1 })}
                className="inline-flex min-h-9 max-w-48 items-center gap-2 rounded-md border border-border-strong bg-surface px-3 text-compact"
              >
                <FileText aria-hidden className="size-4 shrink-0 text-text-muted" />
                <span className="truncate">{file.filename}</span>
                <Eye aria-hidden className="size-4 shrink-0 text-text-muted" />
                <span className="sr-only">Open beside the form</span>
              </button>
            )
          }
        >
          {file && <Reading doc={file} />}
          <div className="grid gap-3 py-2 sm:grid-cols-3">
            <StatTile
              label="Computed"
              value={computed ? `${threePlaces(computed)}%` : '—'}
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
          <Flags calc={record?.percentage} onDismiss={() => confirm.mutate()} />
        </Panel>
        )}

        <Panel title="Details">
          {field('board', 'Board')}
          {field('institution', 'School or college')}
          {level === 'school12' && field('stream', 'Stream')}
          {field('end_year', 'Year of passing', year)}
        </Panel>

        <Panel title="Subjects" note="Pick which marks count towards the percentage.">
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
                {[...(counted ? ['Counted'] : []), 'Subject', 'Marks', 'Max', 'Grade', ''].map(
                  (name, index) => (
                    <span
                      key={index}
                      className={
                        name === 'Marks' || name === 'Max'
                          ? 'pr-3 text-right'
                          : name === 'Subject' || name === 'Grade'
                            ? 'pl-3'
                            : ''
                      }
                    >
                      {name}
                    </span>
                  ),
                )}
              </div>
              <ul>
                {rows.map((row, index) => (
                  <li
                    key={row.id ?? index}
                    className={`grid grid-cols-3 items-center gap-2 border-b border-border py-2 @xl:px-1 @xl:py-0.5 ${columns}`}
                  >
                    {counted && (
                      <label className="order-1 flex min-h-9 items-center gap-2 text-sm @xl:order-none">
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
                      {cell(index, 'name', 'Subject', { required: true })}
                    </div>
                    {cell(index, 'marks', 'Marks', { align: true, ...number })}
                    {cell(index, 'maximum', 'Out of', { align: true, ...number })}
                    {cell(index, 'grade', 'Grade')}
                    <div
                      className={`order-2 flex items-center justify-end gap-0.5 justify-self-end @xl:order-none ${counted ? 'col-span-2' : 'col-span-3'} @xl:col-span-1`}
                    >
                      {flagged(row.id) && (
                        <TriangleAlert
                          data-review
                          aria-label="Check this row against the document"
                          className="size-4 text-warning"
                        />
                      )}
                      <RemoveButton
                        label={`Remove ${row.name || 'subject'}`}
                        onClick={() => form.set({ subjects: rows.filter((_, i) => i !== index) })}
                      />
                    </div>
                  </li>
                ))}
              </ul>
              <AddButton onClick={() => form.set({ subjects: [...rows, blank] })}>
                Add subject
              </AddButton>
            </div>
            <div className="flex items-center justify-between gap-3 rounded-lg border border-accent/30 bg-accent/10 px-4 py-1">
              <span className="text-sm font-medium">Percentage on the marksheet</span>
              <div className="w-32 shrink-0">
                <QuietCell
                  label="Percentage"
                  align
                  {...number}
                  value={draft.printed_percentage}
                  onChange={(value) => form.set({ printed_percentage: value })}
                />
              </div>
            </div>
          </div>
        </Panel>

        {file && fill}
      </div>
    </Form>
  )
}
