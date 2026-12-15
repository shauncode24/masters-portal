import { Documents } from '../../components/profile/Documents'
import { Form, grid, TextArea, useDraft } from '../../components/form'
import { Card, Field } from '../../components/ui'
import { api, call } from '../../lib/api'
import { asInput, text, useProfileChange, type Profile } from '../../lib/profile'

export function PersonalSection({ profile }: { profile: Profile }) {
  const server = Object.fromEntries(
    Object.entries(profile.personal).map(([key, value]) => [key, text(value)]),
  )
  const form = useDraft(server)
  const save = useProfileChange(() =>
    call(api.PUT('/api/profile/personal', { body: asInput(form.draft) })),
  )

  const field = (name: keyof Profile['personal'], label: string, type = 'text', hint?: string) => (
    <Field
      label={label}
      type={type}
      hint={hint}
      value={form.draft[name] ?? ''}
      onChange={(event) => form.set({ [name]: event.target.value })}
      autoComplete="off"
    />
  )

  return (
    <Card title="Personal details">
      <Form
        draft={form}
        onSave={() => save.mutate(undefined, { onSuccess: form.accept })}
        saving={save.isPending}
        saved={save.isSuccess}
        error={save.error}
      >
        <div className={grid}>
          {field('legal_name', 'Legal name', 'text', 'As in your passport')}
          {field('preferred_name', 'Preferred name')}
          {field('date_of_birth', 'Date of birth', 'date', 'Stored encrypted')}
          {field('nationality', 'Nationality')}
          {field('phone', 'Phone', 'tel')}
          {field('contact_email', 'Contact email', 'email')}
          {field('residence_country', 'Country of residence')}
        </div>
        <TextArea
          label="Address"
          value={form.draft.address ?? ''}
          onChange={(event) => form.set({ address: event.target.value })}
        />
        <h3 className="text-sm font-semibold">Passport</h3>
        <p className="text-sm text-text-muted">Only when something needs it.</p>
        <div className={grid}>
          {field('passport_number', 'Passport number', 'text', 'Stored encrypted')}
          {field('passport_country', 'Issuing country')}
          {field('passport_issue_date', 'Issue date', 'date')}
          {field('passport_expiry_date', 'Expiry date', 'date')}
        </div>
      </Form>
      <Documents profile={profile} slot="passport" title="Passport scan" />
    </Card>
  )
}
