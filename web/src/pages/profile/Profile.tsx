import { useAccount } from '../../lib/me'
import { ProfileOverview } from './ProfilePages'

export function Profile() {
  return <ProfileOverview resume={useAccount().preferences.onboarding_step} />
}
