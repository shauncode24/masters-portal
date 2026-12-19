import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ShieldCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Panel, SettingRow } from '../../components/layout'
import { NewPasswordForm } from '../../components/NewPasswordForm'
import { Button, ErrorState, Field, Loading, Notice } from '../../components/ui'
import { supabase } from '../../lib/supabase'

const factorsKey = ['mfa-factors']

async function listFactors() {
  const { data, error } = await supabase.auth.mfa.listFactors()
  if (error) throw error
  return data
}

/** Starts a new authenticator, clearing away any half-finished earlier attempt. */
async function enroll() {
  const { all } = await listFactors()
  for (const factor of all.filter((f) => f.status === 'unverified')) {
    await supabase.auth.mfa.unenroll({ factorId: factor.id })
  }
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp' })
  if (error) throw error
  return data
}

function TwoFactor() {
  const queries = useQueryClient()
  const factors = useQuery({ queryKey: factorsKey, queryFn: listFactors })
  const [code, setCode] = useState('')
  const refresh = () => queries.invalidateQueries({ queryKey: factorsKey })

  const start = useMutation({ mutationFn: enroll })
  const verify = useMutation({
    mutationFn: async (factorId: string) => {
      const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: code.trim() })
      if (error) throw error
    },
    onSuccess: async () => {
      remove.reset()
      setCode('')
      start.reset()
      await refresh()
    },
  })
  const remove = useMutation({
    mutationFn: async (factorId: string) => {
      const { error } = await supabase.auth.mfa.unenroll({ factorId })
      if (error) throw error
      await supabase.auth.refreshSession()
    },
    onSuccess: () => {
      verify.reset()
      return refresh()
    },
  })

  if (factors.isPending) return <Loading />
  if (factors.error) return <ErrorState error={factors.error} onRetry={() => factors.refetch()} />

  const active = factors.data.totp[0]
  const error = start.error ?? verify.error ?? remove.error

  function confirm(event: FormEvent) {
    event.preventDefault()
    if (start.data) verify.mutate(start.data.id)
  }

  return (
    <div className="space-y-3 py-3">
      <SettingRow
        title="Two-step code"
        note={
          <span className="inline-flex items-center gap-1">
            {active && <ShieldCheck aria-hidden className="size-4 text-success" />}
            {active ? 'On: an authenticator app asks for a code at sign-in.' : 'Off. Adds a code from an authenticator app at sign-in.'}
          </span>
        }
      >
        {active ? (
          <Button
            variant="secondary"
            size="sm"
            busy={remove.isPending}
            onClick={() => {
              if (window.confirm('Turn off two-factor login for this account? Signing in will then need only your password.')) {
                remove.mutate(active.id)
              }
            }}
          >
            Turn off
          </Button>
        ) : (
          !start.data && (
            <Button variant="secondary" size="sm" busy={start.isPending} onClick={() => start.mutate()}>
              Turn on
            </Button>
          )
        )}
      </SettingRow>
      {!active && start.data && (
        <form onSubmit={confirm} className="space-y-3">
          <p className="text-sm">
            Scan this with an authenticator app, then enter the code it shows.
          </p>
          <img
            src={start.data.totp.qr_code}
            alt="QR code for your authenticator app"
            className="size-48 rounded-lg bg-qr-background p-2"
          />
          <p className="text-sm text-text-muted">
            Can't scan it? Enter this key: <code className="break-all">{start.data.totp.secret}</code>
          </p>
          <Field
            label="Code"
            inputMode="numeric"
            autoComplete="one-time-code"
            required
            value={code}
            onChange={(event) => setCode(event.target.value)}
          />
          <div className="flex gap-2">
            <Button type="submit" busy={verify.isPending}>
              Turn on
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                void supabase.auth.mfa.unenroll({ factorId: start.data.id })
                start.reset()
                verify.reset()
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      )}
      {verify.isSuccess && active && <Notice tone="success">Two-step code is on.</Notice>}
      {remove.isSuccess && !active && <Notice tone="success">Two-step code is off.</Notice>}
      {error && <Notice tone="danger">{error.message}</Notice>}
    </div>
  )
}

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
        <TwoFactor />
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
