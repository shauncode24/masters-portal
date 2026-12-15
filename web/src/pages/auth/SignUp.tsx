import { useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router'
import { AuthField, AuthLayout, authPrimary, linkClass } from '../../components/AuthLayout'
import { useCaptcha } from '../../components/Captcha'
import { Notice } from '../../components/ui'
import { PRIVACY_POLICY_VERSION, SIGNUP_ENABLED } from '../../lib/config'
import { useSession } from '../../lib/session'
import { supabase } from '../../lib/supabase'

export function SignUp() {
  const { session } = useSession()
  const captcha = useCaptcha()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [accepted, setAccepted] = useState(false)
  // Email verification is switched off for now (see supabase/config.jsonc).
  // const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (session) return <Navigate to="/" replace />

  const signIn = (
    <p className="text-xs text-text-muted">
      Already have an account?{' '}
      <Link to="/login" className={linkClass}>
        Sign in
      </Link>
    </p>
  )

  if (!SIGNUP_ENABLED) {
    return (
      <AuthLayout title="Sign-up is closed" subtitle="New accounts are not being accepted yet.">
        {signIn}
      </AuthLayout>
    )
  }

//   if (sent) {
//     return (
//       <AuthLayout
//         title="Check your email"
//         subtitle={`Open the link we sent to ${email} to confirm your account.`}
//       >
//         {signIn}
//       </AuthLayout>
//     )
//   }

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    const { error: failed } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { privacy_policy_version: PRIVACY_POLICY_VERSION, name: name.trim() },
        emailRedirectTo: window.location.origin,
        captchaToken: captcha.token,
      },
    })
    captcha.reset()
    setBusy(false)
    if (failed) setError(failed.message)
    // else setSent(true)  // Without email verification the new session signs the user in.
  }

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Your records stay yours. Nothing is shared with other users."
    >
      <form onSubmit={submit} className="space-y-4">
        <AuthField
          label="Name"
          autoComplete="name"
          required
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <AuthField
          label="Email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <AuthField
          label="Password"
          type="password"
          autoComplete="new-password"
          required
          minLength={10}
          hint="At least 10 characters."
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        <div className="border-t border-border pt-4">
          <label className="flex items-start gap-2.5 text-xs">
            <input
              type="checkbox"
              required
              checked={accepted}
              onChange={(event) => setAccepted(event.target.checked)}
              className="mt-0.5 size-3.5 shrink-0 accent-[var(--accent)]"
            />
            <span>
              I agree to the{' '}
              <Link to="/privacy" target="_blank" className="underline underline-offset-2">
                privacy policy
              </Link>{' '}
              and how long data is kept. <span className="text-text-muted">Required</span>
            </span>
          </label>
        </div>
        {captcha.element}
        {error && <Notice tone="danger">{error}</Notice>}
        <button type="submit" disabled={busy || !captcha.ready} className={authPrimary}>
          Create account
        </button>
        {/* <p className="text-center text-[11px] text-text-muted">           We’ll email a link to verify your address.         </p> */}
      </form>
      {signIn}
    </AuthLayout>
  )
}
