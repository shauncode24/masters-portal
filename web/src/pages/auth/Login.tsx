import { useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router'
import {
  AuthField,
  AuthLayout,
  authPrimary,
  linkClass,
} from '../../components/AuthLayout'
import { useCaptcha } from '../../components/Captcha'
import { Loading, Notice } from '../../components/ui'
import { useSession } from '../../lib/session'
import { supabase } from '../../lib/supabase'

export function Login() {
  const { session } = useSession()
  const captcha = useCaptcha()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (session === undefined) return <Loading />
  if (session) return <Navigate to="/" replace />

  async function signIn(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    const { error: failed } = await supabase.auth.signInWithPassword({
      email,
      password,
      options: { captchaToken: captcha.token },
    })
    captcha.reset()
    setBusy(false)
    if (failed) setError(failed.message === 'Invalid login credentials' ? 'Email or password is wrong.' : failed.message)
  }

  return (
    <AuthLayout title="Welcome back" subtitle="Sign in to your Master’s file.">
      <form onSubmit={signIn} className="space-y-4">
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
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        {captcha.element}
        {error && <Notice tone="danger">{error}</Notice>}
        <button
          type="submit"
          disabled={busy || !captcha.ready}
          className={authPrimary}
        >
          Sign in
        </button>
      </form>
      <p className="text-xs text-text-muted">
        New here?{' '}
        <Link to="/signup" className={linkClass}>
          Create an account
        </Link>
      </p>
    </AuthLayout>
  )
}
