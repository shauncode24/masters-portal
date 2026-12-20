import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { Button, Field, Notice } from './ui'

export function NewPasswordForm({ onSaved }: { onSaved?: () => void }) {
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ tone: 'success' | 'danger'; message: string }>()

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setResult(undefined)
    const { error } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (error) {
      const message =
        error.code === 'reauthentication_needed'
          ? 'For safety, sign out, sign in again and then change your password.'
          : error.message
      return setResult({ tone: 'danger', message })
    }
    setPassword('')
    setResult({ tone: 'success', message: 'Password changed.' })
    onSaved?.()
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Field
        label="New password"
        type="password"
        autoComplete="new-password"
        required
        minLength={10}
        hint="At least 10 characters, with letters and numbers."
        value={password}
        onChange={(event) => setPassword(event.target.value)}
      />
      {result && <Notice tone={result.tone}>{result.message}</Notice>}
      <Button type="submit" busy={busy}>
        Change password
      </Button>
    </form>
  )
}
