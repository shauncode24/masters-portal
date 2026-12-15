import { Navigate } from 'react-router'
import { WithProfile } from './ProfilePages'

/** The profile opens on its first section. */
export function Profile() {
  return (
    <WithProfile>
      {(profile) => <Navigate to={`/profile/${profile.sections[0]?.key ?? 'personal'}`} replace />}
    </WithProfile>
  )
}
