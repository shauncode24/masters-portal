import { useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router'
import { AuthLayout, linkClass } from '../../components/AuthLayout'
import { useCaptcha } from '../../components/Captcha'
import { Button, Field, Loading, Notice } from '../../components/ui'
import { SIGNUP_ENABLED } from '../../lib/config'
import { useSession } from '../../lib/session'
import { linkError, supabase } from '../../lib/supabase'

export function Login() {
  const { session } = useSession()
  const captcha = useCaptcha()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [linkSent, setLinkSent] = useState(false)
  const [busy, setBusy] = useState<'password' | 'link' | 'code'>()
  const [error, setError] = useState(linkError)

  if (session === undefined) return <Loading />
  if (session) return <Navigate to="/" replace />

  async function signIn(event: FormEvent) {
    event.preventDefault()
    setBusy('password')
    setError(null)
    const { error: failed } = await supabase.auth.signInWithPassword({
      email,
      password,
      options: { captchaToken: captcha.token },
    })
    captcha.reset()
    setBusy(undefined)
    if (failed) setError(failed.message)
  }

  async function sendLink() {
    setBusy('link')
    setError(null)
    const { error: failed } = await supabase.auth.signInWithOtp({
      email,
      options: {
        shouldCreateUser: false,
        emailRedirectTo: window.location.origin,
        captchaToken: captcha.token,
      },
    })
    captcha.reset()
    setBusy(undefined)
    // An unknown address gets the same answer as a known one.
    if (failed && failed.code !== 'otp_disabled') setError(failed.message)
    else setLinkSent(true)
  }

  async function useCode(event: FormEvent) {
    event.preventDefault()
    setBusy('code')
    setError(null)
    const { error: failed } = await supabase.auth.verifyOtp({
      email,
      token: code.trim(),
      type: 'email',
    })
    setBusy(undefined)
    if (failed) setError(failed.message)
  }

  if (linkSent) {
    return (
      <AuthLayout title="Check your email">
        <p className="text-sm text-text-muted">
          If {email} has an account, a sign-in link is on its way. Open it on this device, or type
          the code from the email here. Use the code if you installed the app on your phone.
        </p>
        <form onSubmit={useCode} className="space-y-4">
          <Field
            label="Code from the email"
            inputMode="numeric"
            autoComplete="one-time-code"
            required
            value={code}
            onChange={(event) => setCode(event.target.value)}
          />
          {error && <Notice tone="danger">{error}</Notice>}
          <Button type="submit" busy={busy === 'code'} className="w-full">
            Sign in
          </Button>
        </form>
        <Button
          variant="secondary"
          onClick={() => {
            setLinkSent(false)
            setError(null)
          }}
        >
          Back
        </Button>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout title="Sign in">
      <form onSubmit={signIn} className="space-y-4">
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
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        {captcha.element}
        {error && <Notice tone="danger">{error}</Notice>}
        <Button
          type="submit"
          busy={busy === 'password'}
          disabled={!captcha.ready}
          className="w-full"
        >
          Sign in
        </Button>
        <Button
          variant="secondary"
          busy={busy === 'link'}
          disabled={!captcha.ready || !email.includes('@')}
          onClick={sendLink}
          className="w-full"
        >
          Email me a sign-in link
        </Button>
      </form>
      <p className="flex flex-wrap justify-between gap-2 text-sm">
        <Link to="/forgot-password" className={linkClass}>
          Forgot password?
        </Link>
        {SIGNUP_ENABLED && (
          <Link to="/signup" className={linkClass}>
            Create an account
          </Link>
        )}
      </p>
    </AuthLayout>
  )
}
