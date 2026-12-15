// Syllabus, APS, SOP, LOR and preferences, in the row style of the other profile tabs.
import { useQueryClient } from '@tanstack/react-query'
import { Documents, FillPanel } from '../../components/profile/Documents'
import { Source } from '../../components/profile/Source'
import { Checkbox, Form, useDraft } from '../../components/form'
import { Pill } from '../../components/layout'
import { Panel, RowField, RowGroup, RowSelect, rowControl } from '../../components/rows'
import { api, call, type MeUpdate } from '../../lib/api'
import { COUNTRIES, TERMS, termName } from '../../lib/countries'
import { useAccount, useUpdateMe } from '../../lib/me'
import { asInput, profileKey, text, useProfileChange, type Profile } from '../../lib/profile'

export function SyllabusSection({ profile }: { profile: Profile }) {
  return (
    <Panel
      title="Syllabus files"
      note="Semester booklets or the whole degree syllabus. They are stored now; matching them to your subjects comes later."
    >
      <div className="py-2">
        <Documents profile={profile} slot="syllabus" title="Syllabus files" rename prominent />
      </div>
    </Panel>
  )
}

const APS_STATUS = {
  '': { label: 'Not set', tone: 'neutral' },
  not_started: { label: 'Not started', tone: 'neutral' },
  applied: { label: 'Applied', tone: 'warning' },
  received: { label: 'Certificate received', tone: 'success' },
} as const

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
    <RowField
      label={label}
      type={type}
      value={form.draft[name]}
      onChange={(event) => form.set({ [name]: event.target.value })}
      hint={<Source profile={profile} type="aps" id={me.user_id} field={name} />}
    />
  )
  const status = APS_STATUS[profile.aps.status ?? '']

  return (
    <Form
      draft={form}
      onSave={() => save.mutate(undefined, { onSuccess: form.accept })}
      saving={save.isPending}
      saved={save.isSuccess}
      error={save.error}
    >
      <div className="space-y-5">
        <FillPanel
          profile={profile}
          slot="aps"
          title="your APS certificate"
          note="Upload the certificate and the number and issue date are read for you. Check them, then save."
        />
        <Panel
          title="Application"
          note="Used for applications to Germany."
          action={<Pill tone={status.tone}>{status.label}</Pill>}
        >
          <RowSelect
            label="Application status"
            value={form.draft.status}
            onChange={(event) =>
              form.set({
                status: event.target.value as typeof form.draft.status,
              })
            }
          >
            <option value="">Not set</option>
            <option value="not_started">Not started</option>
            <option value="applied">Applied</option>
            <option value="received">Received</option>
          </RowSelect>
          {field('applied_on', 'Applied on', 'date')}
          {field('certificate_number', 'Certificate number')}
          {field('issued_on', 'Issued on', 'date')}
          <Source profile={profile} type="aps" id={me.user_id} pending />
        </Panel>
      </div>
    </Form>
  )
}

/** Files left behind when the test or experience they belonged to was deleted. */
export function OtherFilesSection({ profile }: { profile: Profile }) {
  return (
    <Panel title="Other files" note="Files that no longer belong to anything.">
      <div className="py-2">
        <Documents profile={profile} slot="other" title="Files not attached to anything" rename />
      </div>
    </Panel>
  )
}

/** One tab each for statements of purpose and recommendation letters. */
export function LettersSection({ profile, kind }: { profile: Profile; kind: 'sop' | 'lor' }) {
  const sop = kind === 'sop'
  return (
    <Panel
      title={sop ? 'Statements of purpose' : 'Recommendation letters'}
      note={`${
        sop
          ? 'Write your statements elsewhere and keep the files here.'
          : 'Keep the letters your referees send you here.'
      } Linking a file to an application comes with the application tracker.`}
    >
      <div className="py-2">
        <Documents
          profile={profile}
          slot={kind}
          title={sop ? 'Statements of purpose' : 'Recommendation letters'}
          rename
          prominent
        />
      </div>
    </Panel>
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

  function intakeRow(country: 'de' | 'us', label: string) {
    const value = form.draft.intake[country]
    const set = (patch: Partial<typeof value>) =>
      form.set({
        intake: { ...form.draft.intake, [country]: { ...value, ...patch } },
      })
    const years = [...new Set([...[0, 1, 2, 3, 4].map((n) => String(thisYear + n)), value.year])]
      .filter(Boolean)
      .sort()
    return (
      <RowGroup label={label}>
        <select
          aria-label={`${label} term`}
          // A term without a year, or the reverse, means nothing.
          required={Boolean(value.year)}
          value={value.term}
          onChange={(event) => set({ term: event.target.value as typeof value.term })}
          className={`${rowControl} w-auto! min-w-36`}
        >
          <option value="">Not set</option>
          {TERMS.map((term) => (
            <option key={term} value={term}>
              {termName(term)}
            </option>
          ))}
        </select>
        <select
          aria-label={`${label} year`}
          required={Boolean(value.term)}
          value={value.year}
          onChange={(event) => set({ year: event.target.value })}
          className={`${rowControl} w-auto! min-w-28`}
        >
          <option value="">Not set</option>
          {years.map((year) => (
            <option key={year} value={year}>
              {year}
            </option>
          ))}
        </select>
      </RowGroup>
    )
  }

  return (
    <Form
      draft={form}
      onSave={save}
      saving={update.isPending}
      saved={update.isSuccess}
      error={update.error}
    >
      <div className="space-y-5">
        <Panel title="Where and what" note="Drives which programmes and rules are shown.">
          <RowGroup label="Countries you are considering">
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
          </RowGroup>
          <RowField
            label="Field of study"
            value={form.draft.study_field}
            onChange={(event) => form.set({ study_field: event.target.value })}
          />
        </Panel>
        <Panel title="Intake and budget">
          {intakeRow('us', 'US intake')}
          {intakeRow('de', 'German intake')}
          <RowGroup label="Total budget">
            <input
              aria-label="Total budget"
              inputMode="numeric"
              pattern="[0-9]*"
              value={form.draft.budget_amount}
              onChange={(event) => form.set({ budget_amount: event.target.value })}
              className={`${rowControl} w-auto! min-w-48`}
            />
            <select
              aria-label="Currency"
              value={form.draft.budget_currency}
              onChange={(event) =>
                form.set({
                  budget_currency: event.target.value as typeof form.draft.budget_currency,
                })
              }
              className={`${rowControl} w-auto! min-w-24`}
            >
              {['INR', 'USD', 'EUR'].map((currency) => (
                <option key={currency}>{currency}</option>
              ))}
            </select>
          </RowGroup>
        </Panel>
      </div>
    </Form>
  )
}
