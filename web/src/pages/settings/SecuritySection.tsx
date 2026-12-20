import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { Panel, SettingRow } from '../../components/layout'
import { NewPasswordForm } from '../../components/NewPasswordForm'
import { Button, Notice } from '../../components/ui'
import { supabase } from '../../lib/supabase'

export function SecuritySection() {
  const [changing, setChanging] = useState(false)
  const everywhere = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.auth.signOut({ scope: 'global' })
      if (error) throw error
    },
  })

  return (
    <Panel title="Security" note="Sign-in and where you are signed in.">
      <div className="divide-y divide-border">
        <div className="pb-3">
          <SettingRow title="Password" note="Change it any time.">
            <Button variant="secondary" size="sm" aria-expanded={changing} onClick={() => setChanging(!changing)}>
              {changing ? 'Close' : 'Change'}
            </Button>
          </SettingRow>
          {changing && <div className="pt-3"><NewPasswordForm /></div>}
        </div>
        <SettingRow title="All devices" note="Ends every session, including this one.">
          <Button variant="secondary" size="sm" busy={everywhere.isPending} onClick={() => everywhere.mutate()}>
            Sign out everywhere
          </Button>
        </SettingRow>
      </div>
      {everywhere.error && <Notice tone="danger">{everywhere.error.message}</Notice>}
    </Panel>
  )
}
