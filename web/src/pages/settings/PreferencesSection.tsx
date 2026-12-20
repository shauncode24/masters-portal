import { Panel, SettingRow } from '../../components/layout'
import { Select } from '../../components/form'
import { deviceZone, zones } from '../../components/TaskSheet'
import { Notice } from '../../components/ui'
import type { MeUpdate } from '../../lib/api'
import { CURRENCIES } from '../../lib/finance'
import { useAccount, useUpdateMe } from '../../lib/me'

/** Choices used wherever a currency or time zone has to be picked, and whether reminders are emailed. */
export function PreferencesSection() {
  const { preferences, email } = useAccount()
  const update = useUpdateMe()
  const save = (change: MeUpdate) => update.mutate(change)

  return (
    <Panel title="Reminders and formats">
      <SettingRow title="Email reminders" note={`Task reminders are also sent to ${email}, so they arrive with the app closed.`}>
        <label className="inline-flex min-h-9 items-center gap-2 text-compact">
          <input
            type="checkbox"
            className="size-4 accent-accent"
            checked={preferences.email_reminders ?? false}
            onChange={(event) => save({ email_reminders: event.target.checked })}
          />
          Send them
        </label>
      </SettingRow>
      <div className="grid gap-3 sm:grid-cols-2">
        <Select
          label="Currency for totals"
          value={preferences.display_currency ?? ''}
          onChange={(event) => save({ display_currency: (event.target.value || null) as MeUpdate['display_currency'] })}
        >
          <option value="">Your budget's currency</option>
          {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
        </Select>
        <Select
          label="Time zone for new tasks"
          value={preferences.timezone ?? ''}
          onChange={(event) => save({ timezone: event.target.value || null })}
        >
          <option value="">This device ({deviceZone()})</option>
          {zones(preferences.timezone ?? deviceZone()).map((z) => <option key={z}>{z}</option>)}
        </Select>
      </div>
      {update.error && <Notice tone="danger">{update.error.message}</Notice>}
    </Panel>
  )
}
