import { Turnstile, type TurnstileInstance } from '@marsidev/react-turnstile'
import { useRef, useState } from 'react'
import { TURNSTILE_SITE_KEY } from '../lib/config'
import { useTheme } from '../lib/theme'

/** The Cloudflare bot check. Without a site key it renders nothing and is always ready. */
export function useCaptcha() {
  const widget = useRef<TurnstileInstance>(null)
  const [token, setToken] = useState<string>()
  const required = TURNSTILE_SITE_KEY !== ''
  const theme = useTheme()

  return {
    token,
    ready: !required || Boolean(token),
    /** Each token works once, so fetch a new one after every attempt. */
    reset() {
      setToken(undefined)
      widget.current?.reset()
    },
    element: required && (
      <Turnstile
        ref={widget}
        siteKey={TURNSTILE_SITE_KEY}
        options={{ theme, size: 'flexible' }}
        onSuccess={setToken}
        onExpire={() => setToken(undefined)}
      />
    ),
  }
}
