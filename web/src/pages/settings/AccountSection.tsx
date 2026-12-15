import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { linkClass } from '../../components/AuthLayout'
import { Panel, SettingRow } from '../../components/layout'
import { Button, Field, Notice } from '../../components/ui'
import { useAccount, useUpdateMe } from '../../lib/me'
import { supabase } from '../../lib/supabase'

export function AccountSection() {
  const me = useAccount()
  const update = useUpdateMe()
  const [name, setName] = useState(me.display_name ?? '')

  function save(event: FormEvent) {
    event.preventDefault()
    update.mutate({ display_name: name })
  }

  return (
    <Panel title="Account" note="How you appear in the app and sign in.">
      <form onSubmit={save} className="grid gap-3 sm:grid-cols-2">
        <Field
          label="Name"
          autoComplete="name"
          maxLength={120}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <Field label="Email" type="email" readOnly value={me.email} />
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <Button type="submit" busy={update.isPending} className="min-h-9 px-3 text-[13px]">
            Save changes
          </Button>
          {update.isSuccess && <Notice tone="success">Saved.</Notice>}
          {update.error && <Notice tone="danger">{update.error.message}</Notice>}
        </div>
      </form>
      <div className="divide-y divide-border border-t border-border pt-3">
        <SettingRow title="Sign out" note="On this device only.">
          <Button variant="secondary" className="min-h-9 px-3 text-[13px]" onClick={() => supabase.auth.signOut({ scope: 'local' })}>
            Sign out
          </Button>
        </SettingRow>
        <SettingRow title="Privacy policy" note="What is stored and why.">
          <Link to="/privacy" className={`text-[13px] ${linkClass}`}>
            Read it
          </Link>
        </SettingRow>
      </div>
    </Panel>
  )
}
