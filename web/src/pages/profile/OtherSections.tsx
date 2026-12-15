// Syllabus, APS, SOP and LOR, and preferences.
import { useQueryClient } from '@tanstack/react-query'
import { Documents } from '../../components/profile/Documents'
import { Source } from '../../components/profile/Source'
import { Checkbox, Form, grid, Select, useDraft } from '../../components/form'
import { Split, Table } from '../../components/layout'
import { useViewer } from '../../components/profile/viewerContext'
import { Card, Field } from '../../components/ui'
import { api, call, type MeUpdate } from '../../lib/api'
import { COUNTRIES, TERMS, termName } from '../../lib/countries'
import { useAccount, useUpdateMe } from '../../lib/me'
import { asInput, profileKey, text, useProfileChange, type Profile } from '../../lib/profile'

export function SyllabusSection({ profile }: { profile: Profile }) {
  return (
    <Card title="Syllabus">
      <p className="text-sm text-text-muted">
        Semester booklets or the whole degree syllabus. They are stored now; matching them to your
        subjects comes later.
      </p>
      <Documents profile={profile} slot="syllabus" title="Syllabus files" rename />
    </Card>
  )
}

export function ApsSection({ profile }: { profile: Profile }) {
  const form = useDraft({
    status: profile.aps.status ?? '',
    applied_on: text(profile.aps.applied_on),
    issued_on: text(profile.aps.issued_on),
    certificate_number: text(profile.aps.certificate_number),
  })
  const save = useProfileChange(() =>
    call(api.PUT('/api/profile/aps', { body: asInput(form.draft) })),
  )
  const me = useAccount()
  const field = (
    name: 'applied_on' | 'issued_on' | 'certificate_number',
    label: string,
    type = 'text',
  ) => (
    <div>
      <Field
        label={label}
        type={type}
        value={form.draft[name]}
        onChange={(event) => form.set({ [name]: event.target.value })}
      />
      <Source profile={profile} type="aps" id={me.user_id} field={name} />
    </div>
  )

  return (
    <Split
      aside={
        <Card title="Document">
          <Documents profile={profile} slot="aps" title="APS certificate" />
        </Card>
      }
    >
      <Card title="APS certificate">
        <p className="text-sm text-text-muted">Used for applications to Germany.</p>
        <Form
          draft={form}
          onSave={() => save.mutate(undefined, { onSuccess: form.accept })}
          saving={save.isPending}
          saved={save.isSuccess}
          error={save.error}
        >
          <div className={grid}>
            <Select
              label="Application status"
              value={form.draft.status}
              onChange={(event) =>
                form.set({ status: event.target.value as typeof form.draft.status })
              }
            >
              <option value="">Not set</option>
              <option value="not_started">Not started</option>
              <option value="applied">Applied</option>
              <option value="received">Received</option>
            </Select>
            {field('applied_on', 'Applied on', 'date')}
            {field('certificate_number', 'Certificate number')}
            {field('issued_on', 'Issued on', 'date')}
          </div>
          <Source profile={profile} type="aps" id={me.user_id} pending />
        </Form>
      </Card>
    </Split>
  )
}

/** Files left behind when the test or experience they belonged to was deleted. */
export function OtherFilesSection({ profile }: { profile: Profile }) {
  return (
    <Card title="Other files">
      <Documents profile={profile} slot="other" title="Files not attached to anything" rename />
    </Card>
  )
}

export function LettersSection({ profile }: { profile: Profile }) {
  const open = useViewer()
  const files = profile.documents.filter(
    (d) => (d.slot === 'sop' || d.slot === 'lor') && !d.superseded,
  )

  return (
    <Split
      aside={
        <Card title="Document">
          <Documents profile={profile} slot="sop" title="Statements of purpose" rename />
          <Documents profile={profile} slot="lor" title="Recommendation letters" rename />
        </Card>
      }
    >
      <Card title="Files">
        <p className="text-sm text-text-muted">
          Storage only. Linking files to applications comes with the application tracker.
        </p>
        <Table
          columns={['Title', 'Type', 'Linked application', 'Added']}
          empty="No statements or letters yet."
          rows={files.map((doc) => ({
            key: doc.id,
            cells: [
              <button
                type="button"
                className="min-h-11 text-left break-all text-accent"
                onClick={() => open({ documentId: doc.id, page: 1 })}
              >
                {doc.title}
              </button>,
              doc.slot.toUpperCase(),
              '—',
              new Date(doc.created_at).toLocaleDateString(undefined, {
                day: 'numeric',
                month: 'short',
              }),
            ],
          }))}
        />
      </Card>
    </Split>
  )
}

export function PreferencesSection() {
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
  const thisYear = new Date().getFullYear()

  function save() {
    const chosen = Object.fromEntries(
      Object.entries(form.draft.intake).map(([country, { term, year }]) => [
        country,
        term && year ? { term, year: Number(year) } : null,
      ]),
    )
    const change: MeUpdate = asInput({
      ...form.draft,
      intake: chosen,
      study_field: form.draft.study_field || null,
      budget_amount: form.draft.budget_amount ? Number(form.draft.budget_amount) : null,
    })
    update.mutate(change, {
      onSuccess: () => {
        form.accept()
        // The section's completeness is worked out with the profile.
        void queries.invalidateQueries({ queryKey: profileKey })
      },
    })
  }

  function intakeFields(country: 'de' | 'us', label: string) {
    const value = form.draft.intake[country]
    const set = (patch: Partial<typeof value>) =>
      form.set({ intake: { ...form.draft.intake, [country]: { ...value, ...patch } } })
    const years = [...new Set([...[0, 1, 2, 3, 4].map((n) => String(thisYear + n)), value.year])]
      .filter(Boolean)
      .sort()
    return (
      <div className="grid grid-cols-2 gap-2">
        <Select
          label={`${label} term`}
          // A term without a year, or the reverse, means nothing.
          required={Boolean(value.year)}
          value={value.term}
          onChange={(event) => set({ term: event.target.value as typeof value.term })}
        >
          <option value="">Not set</option>
          {TERMS.map((term) => (
            <option key={term} value={term}>
              {termName(term)}
            </option>
          ))}
        </Select>
        <Select
          label={`${label} year`}
          required={Boolean(value.term)}
          value={value.year}
          onChange={(event) => set({ year: event.target.value })}
        >
          <option value="">Not set</option>
          {years.map((year) => (
            <option key={year} value={year}>
              {year}
            </option>
          ))}
        </Select>
      </div>
    )
  }

  return (
    <Card title="What you want">
      <Form
        draft={form}
        onSave={save}
        saving={update.isPending}
        saved={update.isSuccess}
        error={update.error}
      >
        <div className="grid items-end gap-3 md:grid-cols-2">
          <fieldset>
            <legend className="text-sm text-text-muted">Countries you are considering</legend>
            <div className="flex gap-4">
              {COUNTRIES.map(({ code, name }) => (
                <Checkbox
                  key={code}
                  label={name}
                  checked={form.draft.countries.includes(code)}
                  onChange={(checked) =>
                    form.set({
                      countries: checked
                        ? [...form.draft.countries, code]
                        : form.draft.countries.filter((c) => c !== code),
                    })
                  }
                />
              ))}
            </div>
          </fieldset>
          <Field
            label="Field of study"
            value={form.draft.study_field}
            onChange={(event) => form.set({ study_field: event.target.value })}
          />
          {intakeFields('de', 'German intake')}
          {intakeFields('us', 'US intake')}
          <Field
            label="Total budget"
            inputMode="numeric"
            pattern="[0-9]*"
            value={form.draft.budget_amount}
            onChange={(event) => form.set({ budget_amount: event.target.value })}
          />
          <Select
            label="Currency"
            value={form.draft.budget_currency}
            onChange={(event) =>
              form.set({
                budget_currency: event.target.value as typeof form.draft.budget_currency,
              })
            }
          >
            {['INR', 'USD', 'EUR'].map((currency) => (
              <option key={currency}>{currency}</option>
            ))}
          </Select>
        </div>
      </Form>
    </Card>
  )
}
