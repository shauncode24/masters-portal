import { COMPACT, PageHead } from '../../components/layout'
import { AccountSection } from './AccountSection'
import { AiSection } from './AiSection'
import { AppearanceSection } from './AppearanceSection'
import { BinSection } from './BinSection'
import { DataSection, DeleteSection } from './DataSection'
import { PreferencesSection } from './PreferencesSection'
import { SecuritySection } from './SecuritySection'

export function Settings() {
  return (
    <div className={`space-y-5 text-compact ${COMPACT}`}>
      <PageHead
        eyebrow="Your account."
        title="Settings"
        note="Your name and sign-in, security, a copy of your data, and how the app looks."
      />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="min-w-0 space-y-5">
          <AccountSection />
          <PreferencesSection />
          <AppearanceSection />
          <DataSection />
        </div>
        <div className="min-w-0 space-y-5">
          <SecuritySection />
          <AiSection />
          <BinSection />
        </div>
      </div>
      <DeleteSection />
    </div>
  )
}

