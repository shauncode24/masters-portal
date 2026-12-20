// Test attempts, grouped by test. The starred attempt is the one to use.
import { Camera, FileText, Pencil, Star, Upload, X } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { Modal } from '../../components/Modal'
import { FillPanel } from '../../components/profile/Documents'
import { Source } from '../../components/profile/Source'
import { Viewer } from '../../components/profile/Viewer'
import { ViewerContext, type Shown } from '../../components/profile/viewerContext'
import { Checkbox, useDraft } from '../../components/form'
import { Pill } from '../../components/layout'
import { AddButton, Cell, Panel } from '../../components/rows'
import { Button, controlClass, Notice } from '../../components/ui'
import { api, call } from '../../lib/api'
import { useAccount } from '../../lib/me'
import {
  asInput,
  fileProblem,
  text,
  uploadDocument,
  useProfileChange,
  type Profile,
  type TestRecord,
} from '../../lib/profile'
import {
  calculateOverall,
  isCalculated,
  kindOf,
  TEST_KINDS,
  testOptionsFor,
  type TestKind,
} from '../../lib/testScores'
import { Dropdown } from '../onboarding/parts'

const day = (iso: string | null | undefined) => {
  if (!iso) return '—'
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

type Part = { name: string; score: string }

/** The same rules as the setup wizard: each part has to be in range and on a step. */
function checkScores(kind: TestKind, parts: Part[], overall: string) {
  for (const part of parts) {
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
  if (!isCalculated(kind) && overall.trim() !== '' && !Number.isFinite(Number(overall))) {
    throw new Error('The overall score must be a number.')
  }
}

/** The parts of a test side by side. A part the test does not define has an editable name. */
function Parts({
  kind,
  parts,
  onChange,
}: {
  kind: TestKind
  parts: Part[]
  onChange: (parts: Part[]) => void
}) {
  const change = (index: number, patch: Partial<Part>) =>
    onChange(parts.map((p, i) => (i === index ? { ...p, ...patch } : p)))
  return (
    <ul className="flex w-full flex-wrap items-end gap-3">
      {parts.map((part, index) => {
        const own = !kind.sections.includes(part.name)
        return (
          <li key={index} className="relative flex items-end gap-2">
            {own && (
              <div className="w-36">
                <Cell
                  labelled
                  label="Section"
                  required
                  value={part.name}
                  onChange={(name) => change(index, { name })}
                />
              </div>
            )}
            <div className={own ? 'w-20' : 'w-32'}>
              <Cell
                labelled
                label={own ? 'Score' : part.name}
                inputMode="decimal"
                value={part.score}
                onChange={(score) => change(index, { score })}
              />
            </div>
            <button
              type="button"
              aria-label={`Remove section ${part.name}`}
              title={`Remove section ${part.name}`}
              onClick={() => onChange(parts.filter((_, i) => i !== index))}
              className="absolute -top-1 right-0 flex size-6 items-center justify-center rounded-md text-text-muted hover:text-danger"
            >
              <X aria-hidden className="size-3.5" />
            </button>
          </li>
        )
      })}
      <li>
        <AddButton onClick={() => onChange([...parts, { name: '', score: '' }])}>
          Add section
        </AddButton>
      </li>
    </ul>
  )
}

function Labelled({
  label,
  hint,
  children,
}: {
  label: string
  /** Where a read value came from; outside the label, as it holds buttons. */
  hint?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <div className="min-w-0 space-y-1">
      <label className="block space-y-1">
        <span className="block text-xs text-text-muted">{label}</span>
        {children}
      </label>
      {hint}
    </div>
  )
}

const blankParts = (kind: TestKind | undefined): Part[] =>
  (kind?.sections ?? []).map((name) => ({ name, score: '' }))

/**
 * One attempt in a dialog. A new one is filled in completely before anything is added; an
 * existing one also has its files, where each read value came from, and Delete.
 */
function TestDialog({
  profile,
  test,
  preset,
  onClose,
  onAdded,
}: {
  profile: Profile
  /** The attempt being edited; without it a new one is added. */
  test?: TestRecord
  /** The test whose group a new attempt is added to; without it the test is chosen here. */
  preset?: string
  onClose: () => void
  /** A new attempt's id, when a file was attached and is now being read. */
  onAdded?: (readId?: string) => void
}) {
  const country = useAccount().preferences.country
  const [label, setLabel] = useState('')
  const [other, setOther] = useState('')
  const picked = preset ? kindOf(preset) : TEST_KINDS.find((k) => k.label === label)
  const form = useDraft({
    name: test?.name ?? '',
    test_date: text(test?.test_date),
    expiry_date: text(test?.expiry_date),
    score: text(test?.score),
    sections: test
      ? test.sections.map((s) => ({ name: s.name, score: text(s.score) }))
      : blankParts(preset ? kindOf(preset) : undefined),
    use_score: test?.use_score ?? false,
  })
  const draft = form.draft
  const chosen = test ? kindOf(draft.name) : picked
  const kind = chosen ?? kindOf('')
  const name = test ? draft.name.trim() : (preset ?? (picked ? (picked.name || other).trim() : ''))
  const [file, setFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const picker = useRef<HTMLInputElement>(null)
  const camera = useRef<HTMLInputElement>(null)
  // Set once a new attempt exists, so that a failed upload can be retried without adding it twice.
  const created = useRef<string | null>(null)
  const overall = isCalculated(kind) ? calculateOverall(kind, draft.sections) : draft.score
  const dirty = test
    ? form.dirty
    : Boolean(
        other ||
          file ||
          draft.test_date ||
          draft.expiry_date ||
          draft.score ||
          draft.use_score ||
          draft.sections.some((p) => p.score),
      )

  // The document being looked at is shown in the dialog: the page's own viewer is behind it.
  const [shown, setShown] = useState<Shown | null>(null)
  const doc = shown && profile.documents.find((d) => d.id === shown.documentId)

  const source = (field: string) =>
    test && <Source profile={profile} type="test" id={test.id} field={field} />

  const save = useProfileChange(async () => {
    checkScores(kind, draft.sections, overall)
    const body = asInput({ ...draft, name, score: overall })
    const id = test?.id ?? created.current
    if (id) {
      return call(api.PUT('/api/profile/tests/{test_id}', { params: { path: { test_id: id } }, body }))
    }
    const next = await call(api.POST('/api/profile/tests', { body }))
    created.current = next.tests.find((t) => !profile.tests.some((o) => o.id === t.id))?.id ?? null
    return next
  })
  const remove = useProfileChange(() =>
    call(api.DELETE('/api/profile/tests/{test_id}', { params: { path: { test_id: test!.id } } })),
  )
  const upload = useProfileChange((picked: File) =>
    uploadDocument(picked, `test:${created.current}`),
  )
  const error = save.error ?? upload.error ?? remove.error

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!name || form.stale) return
    upload.reset()
    save.mutate(undefined, {
      onSuccess: () => {
        if (test) {
          form.accept()
          return onClose()
        }
        const id = created.current
        if (!file || !id) return onAdded?.()
        upload.mutate(file, { onSuccess: () => onAdded?.(id) })
      },
    })
  }

  function pick(picked: File | undefined) {
    if (!picked) return
    const problem = fileProblem(picked)
    setFileError(problem)
    if (!problem) setFile(picked)
  }

  const input = (ref: React.RefObject<HTMLInputElement | null>, photo?: boolean) => (
    <input
      ref={ref}
      type="file"
      hidden
      accept={photo ? 'image/*' : 'application/pdf,image/*,.heic,.heif'}
      capture={photo ? 'environment' : undefined}
      onChange={(event) => {
        pick(event.target.files?.[0])
        event.target.value = ''
      }}
    />
  )

  const title = test ? `${test.name} attempt` : preset ? `New ${preset} attempt` : 'New test'
  return (
    <Modal label={title} dirty={dirty} onClose={onClose} className="sm:max-w-3xl!" outside>
      {(close) => (
        <ViewerContext.Provider value={setShown}>
        <form
          onSubmit={submit}
          data-dirty={dirty}
          className="flex max-h-dvh flex-col sm:max-h-[90dvh]"
        >
          <header className="flex items-center gap-4 border-b border-border bg-surface px-4 py-3 sm:px-5">
            <h2 className="min-w-0 flex-1 font-serif text-lg font-medium">{title}</h2>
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
            {test?.expired && <Notice tone="danger">This score has expired.</Notice>}
            {test && (
              <Labelled label="Test" hint={source('name')}>
                <input
                  required
                  value={draft.name}
                  onChange={(event) => form.set({ name: event.target.value })}
                  className={controlClass}
                />
              </Labelled>
            )}

            {!test && !preset && (
              <div className="grid gap-3 sm:grid-cols-2">
                <Dropdown
                  label="Test"
                  placeholder="Choose a test"
                  value={label}
                  options={testOptionsFor(country)}
                  onChange={(next) => {
                    setLabel(next)
                    form.set({ sections: blankParts(TEST_KINDS.find((k) => k.label === next)) })
                  }}
                />
                {picked && !picked.name && (
                  <Labelled label="Test name">
                    <input
                      required
                      autoFocus
                      autoComplete="off"
                      placeholder="TestDaF, GMAT, …"
                      value={other}
                      onChange={(event) => setOther(event.target.value)}
                      className={controlClass}
                    />
                  </Labelled>
                )}
              </div>
            )}

            {test ? (
              <FillPanel
                nested
                profile={profile}
                slot={`test:${test.id}`}
                title={`your ${test.name} score report`}
                note="Upload it and the scores and dates are read for you. Check them, then save."
              />
            ) : (
              <div className="space-y-2 rounded-lg border border-border bg-surface-muted p-3">
                <div className="flex items-start gap-3">
                  <FileText aria-hidden className="mt-0.5 size-4 shrink-0 text-accent" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-compact font-medium">
                      {file ? file.name : 'Score report'}
                    </p>
                    <p className="text-xs text-text-muted">
                      Read after you add the attempt, filling only what you leave empty.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {input(camera, true)}
                  {input(picker)}
                  <Button variant="secondary" size="sm" onClick={() => camera.current?.click()}>
                    <Camera aria-hidden className="size-4" />
                    Take photo
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => picker.current?.click()}>
                    <Upload aria-hidden className="size-4" />
                    {file ? 'Choose another' : 'Choose file'}
                  </Button>
                  {file && (
                    <Button variant="secondary" size="sm" onClick={() => setFile(null)}>
                      Remove file
                    </Button>
                  )}
                </div>
                {fileError && <Notice tone="danger">{fileError}</Notice>}
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-3">
              <Labelled label="Test date" hint={source('test_date')}>
                <input
                  type="date"
                  value={draft.test_date}
                  onChange={(event) => form.set({ test_date: event.target.value })}
                  className={controlClass}
                />
              </Labelled>
              <Labelled label="Valid until" hint={source('expiry_date')}>
                <input
                  type="date"
                  value={draft.expiry_date}
                  onChange={(event) => form.set({ expiry_date: event.target.value })}
                  className={controlClass}
                />
              </Labelled>
              <Labelled
                label={isCalculated(kind) ? 'Overall (calculated)' : 'Overall score'}
                hint={source('score')}
              >
                <input
                  inputMode="decimal"
                  readOnly={isCalculated(kind)}
                  value={overall}
                  onChange={(event) => form.set({ score: event.target.value })}
                  className={controlClass}
                />
              </Labelled>
            </div>

            {chosen && (
              <div className="space-y-1">
                <p className="text-sm font-medium">Sections</p>
                <Parts
                  kind={kind}
                  parts={draft.sections}
                  onChange={(sections) => form.set({ sections })}
                />
                {source('sections')}
                {kind.hint && <p className="text-xs text-text-muted">{kind.hint}</p>}
              </div>
            )}

            <Checkbox
              label="This is the score to use"
              checked={draft.use_score}
              onChange={(use_score) => form.set({ use_score })}
            />
            {test && <Source profile={profile} type="test" id={test.id} pending />}
          </div>
          <footer className="space-y-2 border-t border-border bg-surface px-4 py-3 sm:px-5">
            {error && (
              <Notice tone="danger">
                {upload.error
                  ? `The attempt was added, but the file was not uploaded. ${error.message}`
                  : error.message}
              </Notice>
            )}
            {form.stale && (
              <div className="flex flex-wrap items-center gap-2">
                <Notice tone="danger">
                  New values arrived while you were typing. Load them before saving; your unsaved
                  changes will be lost.
                </Notice>
                <Button variant="secondary" size="sm" onClick={form.reset}>
                  Load new values
                </Button>
              </div>
            )}
            <div className="flex justify-end gap-2">
              {test && (
                <Button
                  variant="secondary"
                  busy={remove.isPending}
                  className="mr-auto"
                  onClick={() =>
                    window.confirm(`Delete this ${test.name} attempt? Its files move to "other".`) &&
                    remove.mutate(undefined, { onSuccess: onClose })
                  }
                >
                  Delete attempt
                </Button>
              )}
              <Button variant="secondary" onClick={close}>
                Cancel
              </Button>
              <Button
                type="submit"
                busy={save.isPending || upload.isPending}
                disabled={!name || (test && (!dirty || form.stale))}
              >
                {test ? 'Save' : preset ? 'Add attempt' : 'Add test'}
              </Button>
            </div>
          </footer>
        </form>
        </ViewerContext.Provider>
      )}
    </Modal>
  )
}

const columns = '@xl:grid-cols-[1.5rem_8rem_5rem_minmax(0,1fr)_9rem_2.5rem] @xl:items-center'

export function TestsSection({ profile }: { profile: Profile }) {
  const [open, setOpen] = useState<string | null>(null)
  const edited = profile.tests.find((t) => t.id === open)
  // null: closed; '': a new test; otherwise a new attempt of that test.
  const [adding, setAdding] = useState<string | null>(null)
  const names = [...new Map(profile.tests.map((t) => [t.name.toLowerCase(), t.name])).values()]

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <p className="text-compact text-text-muted">
          Every attempt is kept. The starred one is what programmes are checked against.
        </p>
        <AddButton onClick={() => setAdding('')}>Add test</AddButton>
      </div>
      {adding !== null && (
        <TestDialog
          profile={profile}
          preset={adding || undefined}
          onClose={() => setAdding(null)}
          onAdded={(readId) => {
            setAdding(null)
            // Opened, so that what is read from the file can be checked.
            if (readId) setOpen(readId)
          }}
        />
      )}
      {edited && (
        <TestDialog key={edited.id} profile={profile} test={edited} onClose={() => setOpen(null)} />
      )}
      {!profile.tests.length && (
        <p className="text-compact text-text-muted">No test attempts yet.</p>
      )}

      {names.map((name) => {
        const attempts = profile.tests.filter((t) => t.name.toLowerCase() === name.toLowerCase())
        return (
          <Panel
            key={name}
            title={name}
            note={`${attempts.length} ${attempts.length === 1 ? 'attempt' : 'attempts'}`}
            action={<AddButton onClick={() => setAdding(name)}>Add attempt</AddButton>}
          >
            <div className="@container">
              <div
                aria-hidden
                className={`hidden gap-2 border-y border-border px-1 py-2 text-xs text-text-muted @xl:grid ${columns}`}
              >
                {['', 'Date', 'Overall', 'Sections', 'Expires', ''].map((head, index) => (
                  <span key={index}>{head}</span>
                ))}
              </div>
              <ul>
                {attempts.map((t) => (
                  <li key={t.id} className="border-b border-border">
                    <div className={`grid grid-cols-2 gap-2 px-1 py-2 @xl:py-2 ${columns}`}>
                      <span className="flex items-center gap-1 @xl:order-none">
                        {t.use_score ? (
                          <>
                            <Star aria-hidden className="size-4 fill-current text-accent" />
                            <span className="sr-only">Score to use</span>
                          </>
                        ) : (
                          <Star aria-hidden className="size-4 text-border-strong" />
                        )}
                      </span>
                      <span className="text-sm">{day(t.test_date)}</span>
                      <span className="font-serif text-lg tabular-nums">{t.score ?? '—'}</span>
                      <span className="min-w-0 truncate text-sm text-text-muted">
                        {t.sections.map((s) => `${s.name} ${s.score ?? '—'}`).join(' · ') || '—'}
                      </span>
                      <span className="flex flex-wrap items-center gap-2 text-sm">
                        {day(t.expiry_date)}
                        {t.expired && <Pill tone="danger">Expired</Pill>}
                      </span>
                      <button
                        type="button"
                        aria-label={`Edit ${t.name} attempt`} title={`Edit ${t.name} attempt`}
                        onClick={() => setOpen(t.id)}
                        className="inline-flex size-9 items-center justify-center justify-self-end rounded-lg text-text-muted hover:bg-surface-muted"
                      >
                        <Pencil aria-hidden className="size-4" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </Panel>
        )
      })}
    </div>
  )
}
