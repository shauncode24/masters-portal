import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { AuthLayout, linkClass } from '../../components/AuthLayout'
import { useCaptcha } from '../../components/Captcha'
import { Button, Field, Notice } from '../../components/ui'
import { supabase } from '../../lib/supabase'

export function ForgotPassword() {
  const captcha = useCaptcha()
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    const { error: failed } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
      captchaToken: captcha.token,
    })
    captcha.reset()
    setBusy(false)
    if (failed) setError(failed.message)
    else setSent(true)
  }

  return (
    <AuthLayout title="Reset your password">
      {sent ? (
        <Notice tone="success">If {email} has an account, a reset link is on its way.</Notice>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <Field
            label="Email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          {captcha.element}
          {error && <Notice tone="danger">{error}</Notice>}
          <Button type="submit" busy={busy} disabled={!captcha.ready} className="w-full">
            Send reset link
          </Button>
        </form>
      )}
      <p className="text-sm">
        <Link to="/login" className={linkClass}>
          Back to sign in
        </Link>
      </p>
    </AuthLayout>
  )
}
