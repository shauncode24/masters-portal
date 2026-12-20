// The exams a programme asks for, on its form: pick one and its parts open. Every figure is typed,
// the overall included; nothing is worked out from the parts.
import { Plus, Trash2 } from 'lucide-react'
import { Field } from '../../components/ui'
import { kindOf, TEST_KINDS } from '../../lib/testScores'

export interface Exam {
  /** Stays the same while the page is open, for React. */
  key: string
  /** The saved requirement, when there is one. */
  id?: string
  test_name: string
  min_value: string
  parts: { name: string; value: string }[]
  /** An exam the owner names, with parts they name. */
  own: boolean
}

const FOUR = ['Listening', 'Reading', 'Writing', 'Speaking']
/** Exams the profile's list has no parts for. */
const MORE: Record<string, string[]> = {
  GMAT: ['Quantitative', 'Verbal', 'Data insights'],
  TestDaF: FOUR,
  'Goethe-Zertifikat': FOUR,
}

const partsOf = (name: string): string[] => MORE[name] ?? kindOf(name).sections

const choices = (country: 'us' | 'de') => [
  ...TEST_KINDS.filter((k) => k.name && (country === 'de' || k.name !== 'DMAT')).map((k) => k.name),
  ...Object.keys(MORE).filter((n) => country === 'de' || n === 'GMAT'),
]

interface Saved {
  id: string
  kind: string
  test_name?: string | null
  min_value?: number | string | null
  section_mins?: Record<string, number> | null
}

const figure = (v: number | string | null | undefined) => (v === null || v === undefined ? '' : String(Number(v)))

export function toExams(requirements: Saved[]): Exam[] {
  return requirements
    .filter((r) => r.kind === 'test')
    .map((r) => {
      const name = r.test_name ?? ''
      const saved = r.section_mins ?? {}
      const names = [...new Set([...partsOf(name), ...Object.keys(saved)])]
      return {
        key: r.id, id: r.id, test_name: name, min_value: figure(r.min_value),
        parts: names.map((n) => ({ name: n, value: figure(saved[n]) })),
        own: partsOf(name).length === 0,
      }
    })
}

/** As the server takes them: an unnamed exam and an empty part are left out. */
export const examsBody = (exams: Exam[]) =>
  exams
    .filter((e) => e.test_name.trim())
    .map((e) => ({
      ...(e.id ? { id: e.id } : {}),
      test_name: e.test_name.trim(),
      min_value: e.min_value.trim() || null,
      section_mins: Object.fromEntries(e.parts.filter((p) => p.name.trim() && p.value.trim()).map((p) => [p.name.trim(), p.value.trim()])),
    }))

const OTHER = 'other'

export function ExamFields({ country, exams, onChange }: { country: 'us' | 'de'; exams: Exam[]; onChange: (exams: Exam[]) => void }) {
  const patch = (key: string, change: Partial<Exam>) => onChange(exams.map((e) => (e.key === key ? { ...e, ...change } : e)))
  const add = (choice: string) => {
    if (!choice) return
    const name = choice === OTHER ? '' : choice
    onChange([...exams, {
      key: crypto.randomUUID(), test_name: name, min_value: '', own: choice === OTHER || !partsOf(name).length,
      parts: partsOf(name).map((n) => ({ name: n, value: '' })),
    }])
  }
  const used = new Set(exams.map((e) => e.test_name))

  return (
    <div className="space-y-3">
      <div>
        <h3 className="text-compact font-semibold">Exams and scores they ask for</h3>
        <p className="text-xs text-text-muted">Their minimums, not your scores. Type each figure as their page gives it; leave empty what they do not ask.</p>
      </div>
      {exams.map((exam) => (
        <fieldset key={exam.key} className="space-y-3 rounded-lg border border-border-strong p-3">
          <legend className="sr-only">{exam.test_name || 'New exam'}</legend>
          <div className="flex items-end justify-between gap-3">
            {exam.id || (exam.test_name && !exam.own) ? (
              <p className="pb-1 text-sm font-semibold">{exam.test_name}</p>
            ) : (
              <div className="min-w-0 flex-1">
                <Field label="Name of the exam" maxLength={100} value={exam.test_name} onChange={(e) => patch(exam.key, { test_name: e.target.value })} />
              </div>
            )}
            <button
              type="button"
              aria-label={`Remove ${exam.test_name || 'this exam'}`} title={`Remove ${exam.test_name || 'this exam'}`}
              onClick={() => onChange(exams.filter((e) => e.key !== exam.key))}
              className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-text-muted hover:text-danger"
            >
              <Trash2 aria-hidden className="size-4" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Field
              label="Overall minimum" type="number" min={0} step="any" inputMode="decimal"
              value={exam.min_value} onChange={(e) => patch(exam.key, { min_value: e.target.value })}
            />
            {exam.parts.map((part, i) => {
              const set = (change: Partial<typeof part>) => patch(exam.key, { parts: exam.parts.map((x, j) => (j === i ? { ...x, ...change } : x)) })
              return exam.own ? (
                <div key={i} className="col-span-2 flex items-end gap-2">
                  <div className="min-w-0 flex-1"><Field label="Part" maxLength={60} value={part.name} onChange={(e) => set({ name: e.target.value })} /></div>
                  <div className="w-24"><Field label="Minimum" type="number" min={0} step="any" inputMode="decimal" value={part.value} onChange={(e) => set({ value: e.target.value })} /></div>
                </div>
              ) : (
                <Field
                  key={part.name} label={part.name} type="number" min={0} step="any" inputMode="decimal"
                  value={part.value} onChange={(e) => set({ value: e.target.value })}
                />
              )
            })}
          </div>
          {exam.own && (
            <button type="button" onClick={() => patch(exam.key, { parts: [...exam.parts, { name: '', value: '' }] })} className="inline-flex min-h-9 items-center gap-2 text-compact font-medium text-accent">
              <Plus aria-hidden className="size-4" /> Add a part
            </button>
          )}
        </fieldset>
      ))}
      <select
        aria-label="Add an exam"
        value=""
        onChange={(event) => add(event.target.value)}
        className="min-h-10 w-full rounded-lg border border-dashed border-border-strong bg-surface px-3 text-compact font-medium text-accent sm:w-64"
      >
        <option value="">+ Add an exam</option>
        {choices(country).filter((n) => !used.has(n)).map((n) => <option key={n} value={n}>{n}</option>)}
        <option value={OTHER}>Another exam (name it)</option>
      </select>
    </div>
  )
}
