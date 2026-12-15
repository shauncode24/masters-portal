import { Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Documents } from '../../components/profile/Documents'
import { Source } from '../../components/profile/Source'
import { Checkbox, Form, grid, RemoveButton, useDraft } from '../../components/form'
import { Button, Card, Field, Notice } from '../../components/ui'
import { api, call } from '../../lib/api'
import { asInput, text, useProfileChange, type Profile, type TestRecord } from '../../lib/profile'

const KNOWN: Record<string, string[]> = {
  IELTS: ['Listening', 'Reading', 'Writing', 'Speaking'],
  TOEFL: ['Reading', 'Listening', 'Speaking', 'Writing'],
  GRE: ['Verbal', 'Quantitative', 'Analytical writing'],
  DMAT: [],
}

function TestCard({ profile, test }: { profile: Profile; test: TestRecord }) {
  const form = useDraft({
    name: test.name,
    test_date: text(test.test_date),
    expiry_date: text(test.expiry_date),
    score: text(test.score),
    sections: test.sections.map((s) => ({ name: s.name, score: text(s.score) })),
    use_score: test.use_score,
  })
  const params = { path: { test_id: test.id } }
  const save = useProfileChange(() =>
    call(api.PUT('/api/profile/tests/{test_id}', { params, body: asInput(form.draft) })),
  )
  const remove = useProfileChange(() =>
    call(api.DELETE('/api/profile/tests/{test_id}', { params })),
  )
  const sections = form.draft.sections
  const change = (index: number, patch: Partial<(typeof sections)[number]>) =>
    form.set({ sections: sections.map((s, i) => (i === index ? { ...s, ...patch } : s)) })
  const field = (
    name: 'name' | 'test_date' | 'expiry_date' | 'score',
    label: string,
    props = {},
  ) => (
    <div>
      <Field
        label={label}
        value={form.draft[name]}
        onChange={(event) => form.set({ [name]: event.target.value })}
        {...props}
      />
      <Source profile={profile} type="test" id={test.id} field={name} />
    </div>
  )

  return (
    <Card title={test.name}>
      {test.expired && <Notice tone="danger">This score has expired.</Notice>}
      <Documents profile={profile} slot={`test:${test.id}`} title={`${test.name} score report`} />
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
            onClick={() =>
              window.confirm(`Delete this ${test.name} attempt? Its files move to "other".`) &&
              remove.mutate()
            }
          >
            Delete attempt
          </Button>
        }
      >
        <div className={grid}>
          {field('name', 'Test', { required: true })}
          {field('score', 'Overall score')}
          {field('test_date', 'Test date', { type: 'date' })}
          {field('expiry_date', 'Valid until', { type: 'date' })}
        </div>
        {sections.map((section, index) => (
          <div key={index} className="flex items-end gap-2">
            <Field
              label="Section"
              required
              value={section.name}
              onChange={(event) => change(index, { name: event.target.value })}
            />
            <Field
              label={`${section.name || 'Section'} score`}
              value={section.score}
              onChange={(event) => change(index, { score: event.target.value })}
            />
            <RemoveButton
              label={`Remove section ${section.name}`}
              onClick={() => form.set({ sections: sections.filter((_, i) => i !== index) })}
            />
          </div>
        ))}
        <Source profile={profile} type="test" id={test.id} field="sections" />
        <Button
          variant="secondary"
          onClick={() => form.set({ sections: [...sections, { name: '', score: '' }] })}
        >
          <Plus aria-hidden className="size-4" />
          Add section
        </Button>
        <Source profile={profile} type="test" id={test.id} pending />
        <Checkbox
          label="This is the score to use"
          checked={form.draft.use_score}
          onChange={(use_score) => form.set({ use_score })}
        />
      </Form>
    </Card>
  )
}

function AddTest() {
  const [name, setName] = useState('')
  const add = useProfileChange(() => {
    const known = Object.keys(KNOWN).find((k) => k.toLowerCase() === name.trim().toLowerCase())
    const sections = (known ? KNOWN[known] : []).map((section) => ({ name: section, score: '' }))
    return call(
      api.POST('/api/profile/tests', {
        body: asInput({ name: known ?? name, sections }),
      }),
    )
  })

  function submit(event: FormEvent) {
    event.preventDefault()
    add.mutate(undefined, { onSuccess: () => setName('') })
  }

  return (
    <Card title="Add a test attempt">
      <form onSubmit={submit} className="space-y-3">
        <Field
          label="Test name"
          hint="IELTS, TOEFL, GRE, DMAT or any other"
          list="test-names"
          required
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <datalist id="test-names">
          {Object.keys(KNOWN).map((known) => (
            <option key={known} value={known} />
          ))}
        </datalist>
        <Button type="submit" busy={add.isPending}>
          Add test
        </Button>
        {add.error && <Notice tone="danger">{add.error.message}</Notice>}
      </form>
    </Card>
  )
}

export function TestsSection({ profile }: { profile: Profile }) {
  return (
    <div className="space-y-4">
      {profile.tests.map((test) => (
        <TestCard key={test.id} profile={profile} test={test} />
      ))}
      <AddTest />
    </div>
  )
}
