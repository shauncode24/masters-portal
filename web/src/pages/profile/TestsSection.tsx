// Test attempts, grouped by test. The starred attempt is the one to use.
import { ChevronDown, Star } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { FillPanel } from '../../components/profile/Documents'
import { Source } from '../../components/profile/Source'
import { Checkbox, Form, RemoveButton, useDraft } from '../../components/form'
import { Pill } from '../../components/layout'
import { AddButton, Cell, Panel, RowField, RowGroup } from '../../components/rows'
import { Button, Notice } from '../../components/ui'
import { api, call } from '../../lib/api'
import { useAccount } from '../../lib/me'
import { asInput, text, useProfileChange, type Profile, type TestRecord } from '../../lib/profile'
import { calculateOverall, isCalculated, kindOf, TEST_KINDS, testOptionsFor } from '../../lib/testScores'
import { Dropdown, wizardControl } from '../onboarding/parts'

// The same list as the setup wizard, so the two never differ.

const day = (iso: string | null | undefined) => {
  if (!iso) return '—'
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

function Editor({ profile, test }: { profile: Profile; test: TestRecord }) {
  const form = useDraft({
    name: test.name,
    test_date: text(test.test_date),
    expiry_date: text(test.expiry_date),
    score: text(test.score),
    sections: test.sections.map((s) => ({
      name: s.name,
      score: text(s.score),
    })),
    use_score: test.use_score,
  })
  const params = { path: { test_id: test.id } }
  // The same rules as the setup wizard: the overall score follows from the parts for the
  // tests that define it, and each part has to be in range.
  const kind = kindOf(form.draft.name)
  const calculated = isCalculated(kind)
  const overall = calculated ? calculateOverall(kind, form.draft.sections) : form.draft.score
  function validate() {
    for (const part of form.draft.sections) {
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
    if (!calculated && overall.trim() !== '' && !Number.isFinite(Number(overall))) {
      throw new Error('The overall score must be a number.')
    }
  }
  const save = useProfileChange(() => {
    validate()
    return call(
      api.PUT('/api/profile/tests/{test_id}', {
        params,
        body: asInput({ ...form.draft, score: overall }),
      }),
    )
  })
  const remove = useProfileChange(() =>
    call(api.DELETE('/api/profile/tests/{test_id}', { params })),
  )
  const sections = form.draft.sections
  const change = (index: number, patch: Partial<(typeof sections)[number]>) =>
    form.set({
      sections: sections.map((s, i) => (i === index ? { ...s, ...patch } : s)),
    })
  const field = (
    name: 'name' | 'test_date' | 'expiry_date' | 'score',
    label: string,
    props = {},
  ) => (
    <RowField
      label={label}
      value={form.draft[name]}
      onChange={(event) => form.set({ [name]: event.target.value })}
      hint={<Source profile={profile} type="test" id={test.id} field={name} />}
      {...props}
    />
  )

  return (
    <div className="space-y-4 px-1 pt-2 pb-3">
      {test.expired && <Notice tone="danger">This score has expired.</Notice>}
      <FillPanel
        nested
        profile={profile}
        slot={`test:${test.id}`}
        title={`your ${test.name} score report`}
        note="Upload it and the scores and dates are read for you. Check them, then save."
      />
      <Form
        draft={form}
        onSave={() => save.mutate(undefined, { onSuccess: form.accept })}
        saving={save.isPending}
        saved={save.isSuccess}
        error={save.error ?? remove.error}
        actions={
          <Button
            variant="secondary"
            busy={remove.isPending}
            className="min-h-9! px-3 text-[13px]"
            onClick={() =>
              window.confirm(`Delete this ${test.name} attempt? Its files move to "other".`) &&
              remove.mutate()
            }
          >
            Delete attempt
          </Button>
        }
      >
        <div>
          {field('name', 'Test', { required: true })}
          {field('score', calculated ? 'Overall score (calculated)' : 'Overall score', {
            readOnly: calculated,
            value: overall,
          })}
          {field('test_date', 'Test date', { type: 'date' })}
          {field('expiry_date', 'Valid until', { type: 'date' })}
          <RowGroup
            label="Sections"
            hint={<Source profile={profile} type="test" id={test.id} field="sections" />}
          >
            <ul className="w-full space-y-1.5">
              {sections.map((section, index) => (
                <li key={index} className="grid grid-cols-[1fr_6rem_auto] items-end gap-2">
                  <Cell
                    labelled
                    label="Section"
                    required
                    value={section.name}
                    onChange={(name) => change(index, { name })}
                  />
                  <Cell
                    labelled
                    label={`${section.name || 'Section'} score`}
                    value={section.score}
                    onChange={(score) => change(index, { score })}
                  />
                  <RemoveButton
                    label={`Remove section ${section.name}`}
                    onClick={() =>
                      form.set({
                        sections: sections.filter((_, i) => i !== index),
                      })
                    }
                  />
                </li>
              ))}
            </ul>
            <AddButton
              onClick={() => form.set({ sections: [...sections, { name: '', score: '' }] })}
            >
              Add section
            </AddButton>
          </RowGroup>
          <RowGroup label="Score to use">
            <Checkbox
              label="This is the score to use"
              checked={form.draft.use_score}
              onChange={(use_score) => form.set({ use_score })}
            />
          </RowGroup>
        </div>
        <Source profile={profile} type="test" id={test.id} pending />
      </Form>
    </div>
  )
}

function AddTest({
  existing,
  onDone,
}: {
  /** Ids of the tests already there, to tell which one the server just made. */
  existing: string[]
  /** Called with the new test's id, or nothing when cancelled. */
  onDone: (created?: string) => void
}) {
  const [label, setLabel] = useState('')
  const [other, setOther] = useState('')
  const kind = TEST_KINDS.find((k) => k.label === label)
  const name = kind ? (kind.name || other).trim() : ''
  const add = useProfileChange(() =>
    call(
      api.POST('/api/profile/tests', {
        body: asInput({
          name,
          sections: (kind?.sections ?? []).map((section) => ({ name: section, score: '' })),
        }),
      }),
    ),
  )

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!name) return
    add.mutate(undefined, {
      onSuccess: (profile) => {
        setLabel('')
        setOther('')
        onDone(profile.tests.find((t) => !existing.includes(t.id))?.id)
      },
    })
  }

  return (
    <form onSubmit={submit} className="space-y-2 border-b border-border pb-3">
      <div className="flex flex-wrap items-end gap-2">
        <Dropdown
          label="Test"
          placeholder="Choose a test"
          value={label}
          options={testOptionsFor(useAccount().preferences.country)}
          onChange={setLabel}
          className="min-w-48 flex-1"
        />
        {kind && !kind.name && (
          <label className="block min-w-48 flex-1 space-y-1.5">
            <span className="block text-xs text-text-muted">Test name</span>
            <input
              required
              autoFocus
              autoComplete="off"
              placeholder="TestDaF, GMAT, …"
              value={other}
              onChange={(event) => setOther(event.target.value)}
              className={wizardControl}
            />
          </label>
        )}
        <Button type="submit" busy={add.isPending} disabled={!name} className="min-h-9! px-3 text-[13px]">
          Add test
        </Button>
        <Button variant="secondary" className="min-h-9! px-3 text-[13px]" onClick={() => onDone()}>
          Cancel
        </Button>
      </div>
      {add.error && <Notice tone="danger">{add.error.message}</Notice>}
    </form>
  )
}

const columns = '@xl:grid-cols-[1.5rem_8rem_5rem_minmax(0,1fr)_9rem_2.5rem] @xl:items-center'

export function TestsSection({ profile }: { profile: Profile }) {
  const [open, setOpen] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const names = [...new Map(profile.tests.map((t) => [t.name.toLowerCase(), t.name])).values()]

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <p className="text-[13px] text-text-muted">
          Every attempt is kept. The starred one is what programmes are checked against.
        </p>
        <AddButton disabled={adding} onClick={() => setAdding(true)}>
          Add test
        </AddButton>
      </div>
      {adding && (
        <AddTest
          existing={profile.tests.map((t) => t.id)}
          onDone={(created) => {
            setAdding(false)
            // A new test opens straight into its editor, ready for the scores.
            if (created) setOpen(created)
          }}
        />
      )}
      {!profile.tests.length && !adding && (
        <p className="text-[13px] text-text-muted">No test attempts yet.</p>
      )}

      {names.map((name) => {
        const attempts = profile.tests.filter((t) => t.name.toLowerCase() === name.toLowerCase())
        return (
          <Panel
            key={name}
            title={name}
            note={`${attempts.length} ${attempts.length === 1 ? 'attempt' : 'attempts'}`}
            collapsible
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
                    <div className={`grid grid-cols-2 gap-2 px-1 py-2 @xl:py-1.5 ${columns}`}>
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
                        aria-expanded={open === t.id}
                        aria-label={`Edit ${t.name} attempt`}
                        onClick={() => setOpen(open === t.id ? null : t.id)}
                        className="inline-flex size-9 items-center justify-center justify-self-end rounded-lg text-text-muted hover:bg-surface-muted"
                      >
                        <ChevronDown
                          aria-hidden
                          className={`size-4 transition-transform ${open === t.id ? 'rotate-180' : ''}`}
                        />
                      </button>
                    </div>
                    {/* Stays mounted, so typing survives closing it. */}
                    <div hidden={open !== t.id} className="pb-3">
                      <Editor profile={profile} test={t} />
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
