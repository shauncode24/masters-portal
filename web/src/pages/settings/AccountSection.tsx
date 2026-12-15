import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { linkClass } from '../../components/AuthLayout'
import { Button, Card, Field, Notice } from '../../components/ui'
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
    <Card title="Account">
      <p className="text-sm">
        Signed in as <strong className="break-all">{me.email}</strong>
      </p>
      <form onSubmit={save} className="space-y-4">
        <Field
          label="Name"
          autoComplete="name"
          maxLength={120}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        {update.isSuccess && <Notice tone="success">Saved.</Notice>}
        {update.error && <Notice tone="danger">{update.error.message}</Notice>}
        <Button type="submit" busy={update.isPending}>
          Save name
        </Button>
      </form>
      <div className="flex flex-wrap items-center gap-4">
        <Button variant="secondary" onClick={() => supabase.auth.signOut({ scope: 'local' })}>
          Sign out
        </Button>
        <Link to="/privacy" className={`text-sm ${linkClass}`}>
          Privacy policy
        </Link>
      </div>
    </Card>
  )
}
