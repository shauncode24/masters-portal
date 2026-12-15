// Syllabus, APS, SOP and LOR, and preferences.
import { useQueryClient } from '@tanstack/react-query'
import { Documents } from '../../components/profile/Documents'
import { Source } from '../../components/profile/Source'
import { Checkbox, Form, grid, Select, useDraft } from '../../components/form'
import { Card, Field } from '../../components/ui'
import { api, call, type MeUpdate } from '../../lib/api'
import { COUNTRIES } from '../../lib/countries'
import { useAccount, useUpdateMe } from '../../lib/me'
import { asInput, profileKey, text, useProfileChange, type Profile } from '../../lib/profile'
import { IntakeSection } from '../settings/IntakeSection'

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
    <Card title="APS certificate">
      <p className="text-sm text-text-muted">Used for applications to Germany.</p>
      <Documents profile={profile} slot="aps" title="Certificate" />
      <Form
        draft={form}
        onSave={() => save.mutate(undefined, { onSuccess: form.accept })}
        saving={save.isPending}
        saved={save.isSuccess}
        error={save.error}
      >
        <div className={grid}>
          <Select
            label="Status"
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
          {field('issued_on', 'Issued on', 'date')}
          {field('certificate_number', 'Certificate number')}
        </div>
        <Source profile={profile} type="aps" id={me.user_id} pending />
      </Form>
    </Card>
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
  return (
    <Card title="SOP and recommendation letters">
      <p className="text-sm text-text-muted">
        Storage only. Give each file a title. Linking them to applications comes with the
        application tracker.
      </p>
      <Documents profile={profile} slot="sop" title="Statements of purpose" rename />
      <Documents profile={profile} slot="lor" title="Recommendation letters" rename />
    </Card>
  )
}

export function PreferencesSection() {
  const { preferences } = useAccount()
  const update = useUpdateMe()
  const queries = useQueryClient()
  const form = useDraft({
    countries: preferences.countries ?? [],
    study_field: text(preferences.study_field),
    budget_amount: text(preferences.budget_amount),
    budget_currency: preferences.budget_currency ?? 'INR',
  })

  function save() {
    const change: MeUpdate = asInput({
      ...form.draft,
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

  return (
    <div className="space-y-4">
      <Card title="Preferences">
        <Form
          draft={form}
          onSave={save}
          saving={update.isPending}
          saved={update.isSuccess}
          error={update.error}
        >
          <fieldset>
            <legend className="text-sm font-medium">Countries you are considering</legend>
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
          <div className={grid}>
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
      <IntakeSection />
    </div>
  )
}
