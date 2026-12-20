import { Panel } from '../../components/layout'
import { Select } from '../../components/form'
import { deviceZone, zones } from '../../components/TaskSheet'
import { Notice } from '../../components/ui'
import type { MeUpdate } from '../../lib/api'
import { CURRENCIES } from '../../lib/finance'
import { useAccount, useUpdateMe } from '../../lib/me'

/** Choices used wherever a currency or time zone has to be picked. */
export function PreferencesSection() {
  const { preferences } = useAccount()
  const update = useUpdateMe()
  const save = (change: MeUpdate) => update.mutate(change)

  return (
    <Panel title="Formats">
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
