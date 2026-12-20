import { useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router'
import { AuthField, AuthLayout, authPrimary, linkClass } from '../../components/AuthLayout'
import { useCaptcha } from '../../components/Captcha'
import { Notice } from '../../components/ui'
import { AI_CONSENT_VERSION, PRIVACY_POLICY_VERSION } from '../../lib/config'
import { ALWAYS_SENT, NEVER_SENT } from '../../lib/copilot'
import { useSession } from '../../lib/session'
import { supabase } from '../../lib/supabase'

const checkbox = 'mt-0.5 size-4 shrink-0 accent-[var(--accent)]'

export function SignUp() {
  const { session } = useSession()
  const captcha = useCaptcha()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [accepted, setAccepted] = useState(false)
  const [ai, setAi] = useState(false)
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

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    const { error: failed } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          privacy_policy_version: PRIVACY_POLICY_VERSION,
          ...(ai && { ai_consent_version: AI_CONSENT_VERSION }),
          name: name.trim(),
        },
        captchaToken: captcha.token,
      },
    })
    captcha.reset()
    setBusy(false)
    if (failed) setError(failed.message)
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
          hint="At least 10 characters, with letters and numbers."
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        <div className="space-y-3 border-t border-border pt-4">
          <label className="flex items-start gap-3 text-xs">
            <input
              type="checkbox"
              required
              checked={accepted}
              onChange={(event) => setAccepted(event.target.checked)}
              className={checkbox}
            />
            <span>
              I have read and accept the{' '}
              <Link to="/privacy" target="_blank" className="underline underline-offset-2">
                Privacy Policy
              </Link>{' '}
              and{' '}
              <Link to="/privacy#retention" target="_blank" className="underline underline-offset-2">
                Data Retention Policy
              </Link>
              . <span className="text-text-muted">Required</span>
            </span>
          </label>
          <div className="space-y-1">
            <label className="flex items-start gap-3 text-xs">
              <input
                type="checkbox"
                checked={ai}
                onChange={(event) => setAi(event.target.checked)}
                aria-describedby="ai-consent-note"
                className={checkbox}
              />
              <span>
                Allow AI processing of my data. <span className="text-text-muted">Optional</span>
              </span>
            </label>
            <div className="space-y-1 pl-7 text-xs text-text-muted">
              <p id="ai-consent-note">
                When you use the AI Copilot, some of your records are sent to Groq, a company in the
                United States. You can change this later.
              </p>
              <details>
                <summary className="cursor-pointer underline underline-offset-2">What is shared</summary>
                <p className="mt-1">
                  Sent: {ALWAYS_SENT}. Marks, money and your own notes are sent only if you switch each
                  one on in Settings. {NEVER_SENT} The AI works only on accounts the administrator has
                  enabled.
                </p>
              </details>
            </div>
          </div>
        </div>
        {captcha.element}
        {error && <Notice tone="danger">{error}</Notice>}
        <button type="submit" disabled={busy || !captcha.ready} className={authPrimary}>
          Create account
        </button>
      </form>
      {signIn}
    </AuthLayout>
  )
}
