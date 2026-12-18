import { useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router'
// import { Mail } from 'lucide-react'
import {
  AuthField,
  AuthLayout,
  // authOutline,
  authPrimary,
  // Divider,
  linkClass,
} from '../../components/AuthLayout'
import { useCaptcha } from '../../components/Captcha'
import { Loading, Notice } from '../../components/ui'
import { SIGNUP_ENABLED } from '../../lib/config'
import { useSession } from '../../lib/session'
import { linkError, supabase } from '../../lib/supabase'

export function Login() {
  const { session } = useSession()
  const captcha = useCaptcha()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
//   const [code, setCode] = useState('')
//   const [linkSent, setLinkSent] = useState(false)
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
    if (failed) setError(failed.message === 'Invalid login credentials' ? 'Email or password is wrong.' : failed.message)
  }

//   async function sendLink() {
//     setBusy('link')
//     setError(null)
//     const { error: failed } = await supabase.auth.signInWithOtp({
//       email,
//       options: {
//         shouldCreateUser: false,
//         emailRedirectTo: window.location.origin,
//         captchaToken: captcha.token,
//       },
//     })
//     captcha.reset()
//     setBusy(undefined)
//     // An unknown address gets the same answer as a known one.
//     if (failed && failed.code !== 'otp_disabled') setError(failed.message)
//     else setLinkSent(true)
//   }
//
//   async function useCode(event: FormEvent) {
//     event.preventDefault()
//     setBusy('code')
//     setError(null)
//     const { error: failed } = await supabase.auth.verifyOtp({
//       email,
//       token: code.trim(),
//       type: 'email',
//     })
//     setBusy(undefined)
//     if (failed) setError(failed.message)
//   }
//
//   if (linkSent) {
//     return (
//       <AuthLayout
//         title="Check your email"
//         subtitle={`If ${email} has an account, a sign-in link is on its way. Open it on this device, or type the code from the email here.`}
//       >
//         <form onSubmit={useCode} className="space-y-4">
//           <AuthField
//             label="Code from the email"
//             inputMode="numeric"
//             autoComplete="one-time-code"
//             required
//             value={code}
//             onChange={(event) => setCode(event.target.value)}
//           />
//           {error && <Notice tone="danger">{error}</Notice>}
//           <button type="submit" disabled={busy === 'code'} className={authPrimary}>
//             Sign in
//           </button>
//         </form>
//         <button
//           type="button"
//           className={authOutline}
//           onClick={() => {
//             setLinkSent(false)
//             setError(null)
//           }}
//         >
//           Back
//         </button>
//       </AuthLayout>
//     )
//   }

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
          action={
            <Link to="/forgot-password" className={`text-xs ${linkClass} font-normal`}>
              Forgot password?
            </Link>
          }
        />
        {captcha.element}
        {error && <Notice tone="danger">{error}</Notice>}
        <button
          type="submit"
          disabled={busy === 'password' || !captcha.ready}
          className={authPrimary}
        >
          Sign in
        </button>
      </form>
      {/* Email sign-in link switched off for now.
      <Divider>or</Divider>
      <button
        type="button"
        disabled={busy === 'link' || !captcha.ready || !email.includes('@')}
        onClick={sendLink}
        className={authOutline}
      >
        <Mail aria-hidden className="size-3.5" />
        Email me a sign-in link
      </button>
      */}
      {SIGNUP_ENABLED && (
        <p className="text-xs text-text-muted">
          New here?{' '}
          <Link to="/signup" className={linkClass}>
            Create an account
          </Link>
        </p>
      )}
    </AuthLayout>
  )
}
