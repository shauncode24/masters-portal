import { Documents } from '../../components/profile/Documents'
import { Form, useDraft } from '../../components/form'
import { Pill } from '../../components/layout'
import { Panel, RowField, RowText } from '../../components/rows'
import { api, call } from '../../lib/api'
import { formatDay } from '../../lib/planner'
import { asInput, text, useProfileChange, type Profile } from '../../lib/profile'

const PASSPORT = {
  valid: { tone: 'success', label: 'Valid' },
  expiring: { tone: 'warning', label: 'Expiring soon' },
  expired: { tone: 'danger', label: 'Expired' },
} as const

/** Worked out by the server from the saved expiry date and the chosen intake. */
function PassportStatus({ profile }: { profile: Profile }) {
  const passport = profile.passport
  const expiry = profile.personal.passport_expiry_date
  if (!passport || !expiry) return null
  const { tone, label } = PASSPORT[passport.status]
  return (
    <div role="status" className="flex flex-wrap items-center gap-2 py-2 text-compact">
      <Pill tone={tone}>{label}</Pill>
      <span className="text-text-muted">
        {passport.status === 'valid' && `Expires ${formatDay(expiry)}.`}
        {passport.status === 'expired' && `Expired on ${formatDay(expiry)}. Renew it before you apply.`}
        {passport.status === 'expiring' &&
          `Expires ${formatDay(expiry)}. It should be valid until at least ${formatDay(passport.needed_until)}, so renew it.`}
      </span>
    </div>
  )
}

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
        <Panel title="Identity" note="Exactly as on your passport.">
          {field('legal_name', 'Legal name', 'text', 'As in your passport')}
          {field('preferred_name', 'Preferred name')}
          {field('date_of_birth', 'Date of birth', 'date', 'Stored encrypted')}
          {field('nationality', 'Nationality')}
        </Panel>

        <Panel title="Contact">
          {field('contact_email', 'Email', 'email')}
          {field('phone', 'Phone', 'tel')}
          {field('residence_country', 'Country of residence')}
          <RowText
            label="Address"
            value={form.draft.address ?? ''}
            onChange={(event) => form.set({ address: event.target.value })}
          />
        </Panel>

        <Panel
          title="Passport"
          note="Only when an application or visa step asks for it."
        >
          <PassportStatus profile={profile} />
          {field('passport_number', 'Number', 'text', 'Stored encrypted')}
          {field('passport_country', 'Issuing country')}
          {field('passport_issue_date', 'Issued', 'date')}
          {field('passport_expiry_date', 'Expires', 'date')}
          <div className="py-2">
            <Documents profile={profile} slot="passport" title="Passport scan" />
          </div>
        </Panel>
      </div>
    </Form>
  )
}
