import { useMutation } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { linkClass } from '../../components/AuthLayout'
import { Panel, SettingRow } from '../../components/layout'
import { Button, Field, Notice } from '../../components/ui'
import { useAccount, useUpdateMe } from '../../lib/me'
import { supabase } from '../../lib/supabase'

/** The new address takes over once its owner has confirmed it. */
function ChangeEmail() {
  const [open, setOpen] = useState(false)
  const [email, setEmail] = useState('')
  const change = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.auth.updateUser({ email })
      if (error) throw new Error(error.message)
      return data.user.new_email
    },
  })
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="min-h-9 text-[13px] font-medium text-accent">
        Change email
      </button>
    )
  }
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        change.mutate()
      }}
    >
      <div className="min-w-52 flex-1">
        <Field label="New email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      <Button type="submit" busy={change.isPending} className="min-h-9 px-3 text-[13px]">Send</Button>
      {change.isSuccess && (
        <Notice tone="success">
          {change.data ? 'Check your inbox and confirm the new address.' : 'Email changed. It shows here after you sign in again.'}
        </Notice>
      )}
      {change.error && <Notice tone="danger">{change.error.message}</Notice>}
    </form>
  )
}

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
        <Field label="Sign-in email" type="email" readOnly value={me.email} />
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <Button type="submit" busy={update.isPending} className="min-h-9 px-3 text-[13px]">
            Save changes
          </Button>
          {update.isSuccess && <Notice tone="success">Saved.</Notice>}
          {update.error && <Notice tone="danger">{update.error.message}</Notice>}
        </div>
      </form>
      <ChangeEmail />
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
