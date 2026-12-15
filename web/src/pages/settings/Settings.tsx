import { PageHeader } from '../../components/layout'
import { AccountSection } from './AccountSection'
import { AppearanceSection } from './AppearanceSection'
import { DataSection } from './DataSection'
import { SecuritySection } from './SecuritySection'

export function Settings() {
  return (
    <>
      <PageHeader title="Settings" />
      <div className="grid items-start gap-6 md:grid-cols-2 xl:grid-cols-3">
        <AccountSection />
        <SecuritySection />
        <DataSection />
        <AppearanceSection />
      </div>
    </>
  )
}
