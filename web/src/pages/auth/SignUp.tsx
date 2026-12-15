import { useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router'
import { AuthLayout, linkClass } from '../../components/AuthLayout'
import { useCaptcha } from '../../components/Captcha'
import { Button, Field, Notice } from '../../components/ui'
import { PRIVACY_POLICY_VERSION, SIGNUP_ENABLED } from '../../lib/config'
import { useSession } from '../../lib/session'
import { supabase } from '../../lib/supabase'

export function SignUp() {
  const { session } = useSession()
  const captcha = useCaptcha()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [accepted, setAccepted] = useState(false)
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (session) return <Navigate to="/" replace />

  const signIn = (
    <p className="text-sm">
      <Link to="/login" className={linkClass}>
        Back to sign in
      </Link>
    </p>
  )

  if (!SIGNUP_ENABLED) {
    return (
      <AuthLayout title="Sign-up is closed">
        <p className="text-sm text-text-muted">New accounts are not being accepted yet.</p>
        {signIn}
      </AuthLayout>
    )
  }

  if (sent) {
    return (
      <AuthLayout title="Check your email">
        <p className="text-sm text-text-muted">
          Open the link we sent to {email} to confirm your account.
        </p>
        {signIn}
      </AuthLayout>
    )
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    const { error: failed } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { privacy_policy_version: PRIVACY_POLICY_VERSION },
        emailRedirectTo: window.location.origin,
        captchaToken: captcha.token,
      },
    })
    captcha.reset()
    setBusy(false)
    if (failed) setError(failed.message)
    else setSent(true)
  }

  return (
    <AuthLayout title="Create your account">
      <form onSubmit={submit} className="space-y-4">
        <Field
          label="Email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <Field
          label="Password"
          type="password"
          autoComplete="new-password"
          required
          minLength={10}
          hint="At least 10 characters."
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        <label className="flex min-h-11 items-start gap-3 text-sm">
          <input
            type="checkbox"
            required
            checked={accepted}
            onChange={(event) => setAccepted(event.target.checked)}
            className="mt-0.5 size-5 shrink-0 accent-accent"
          />
          <span>
            I accept the{' '}
            <Link to="/privacy" target="_blank" className={linkClass}>
              privacy policy
            </Link>
            .
          </span>
        </label>
        {captcha.element}
        {error && <Notice tone="danger">{error}</Notice>}
        <Button type="submit" busy={busy} disabled={!captcha.ready} className="w-full">
          Create account
        </Button>
      </form>
      {signIn}
    </AuthLayout>
  )
}
