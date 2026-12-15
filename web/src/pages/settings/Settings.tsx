import { DataSection } from './DataSection'
import { IntakeSection } from './IntakeSection'
import { AccountSection } from './AccountSection'
import { SecuritySection } from './SecuritySection'

export function Settings() {
  return (
    <div className="max-w-2xl space-y-4">
      <AccountSection />
      <IntakeSection />
      <SecuritySection />
      <DataSection />
    </div>
  )
}
