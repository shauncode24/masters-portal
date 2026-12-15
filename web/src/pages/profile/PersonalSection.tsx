import { Documents } from '../../components/profile/Documents'
import { Form, useDraft } from '../../components/form'
import { RowField, RowText, SubHead } from '../../components/rows'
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
    <RowField
      label={label}
      type={type}
      hint={hint}
      value={form.draft[name] ?? ''}
      onChange={(event) => form.set({ [name]: event.target.value })}
      autoComplete="off"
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
        <section className="border-t border-border">
          {field('legal_name', 'Legal name', 'text', 'As in your passport')}
          {field('preferred_name', 'Preferred name')}
          {field('date_of_birth', 'Date of birth', 'date', 'Stored encrypted')}
          {field('contact_email', 'Email', 'email')}
          {field('phone', 'Phone', 'tel')}
          {field('residence_country', 'Country of residence')}
          {field('nationality', 'Nationality')}
          <RowText
            label="Address"
            value={form.draft.address ?? ''}
            onChange={(event) => form.set({ address: event.target.value })}
          />
        </section>

        <section className="space-y-2">
          <SubHead title="Passport">Only when an application or visa step asks for it.</SubHead>
          <div className="border-t border-border">
            {field('passport_number', 'Number', 'text', 'Stored encrypted')}
            {field('passport_country', 'Issuing country')}
            {field('passport_issue_date', 'Issued', 'date')}
            {field('passport_expiry_date', 'Expires', 'date')}
          </div>
          <Documents profile={profile} slot="passport" title="Passport scan" />
        </section>
      </div>
    </Form>
  )
}
