import { useState, type FormEvent } from 'react'
import { AuthLayout } from '../../components/AuthLayout'
import { Button, Field, Notice } from '../../components/ui'
import { supabase } from '../../lib/supabase'

export function MfaChallenge({ onVerified }: { onVerified: () => void }) {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    const factors = await supabase.auth.mfa.listFactors()
    const factor = factors.data?.totp[0]
    const failed = factor
      ? (await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code: code.trim() }))
          .error
      : (factors.error ?? new Error('No authenticator is set up for this account.'))
    setBusy(false)
    if (failed) setError(failed.message)
    else onVerified()
  }

  return (
    <AuthLayout title="Two-factor code">
      <form onSubmit={submit} className="space-y-4">
        <Field
          label="Code from your authenticator app"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9 ]{6,7}"
          required
          autoFocus
          value={code}
          onChange={(event) => setCode(event.target.value)}
        />
        {error && <Notice tone="danger">{error}</Notice>}
        <Button type="submit" busy={busy} className="w-full">
          Verify
        </Button>
      </form>
      <Button variant="secondary" onClick={() => supabase.auth.signOut({ scope: 'local' })}>
        Sign out
      </Button>
    </AuthLayout>
  )
}
