// The browser uses Supabase only for sign-in and the session. All data goes through the API.
import { createClient } from '@supabase/supabase-js'
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './config'

// An expired or used email link comes back with the reason in the URL. Read it before
// the client clears the address and before routing redirects away from it.
const fragment = new URLSearchParams(window.location.hash.slice(1))
export const linkError = fragment.get('error_description')

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY)
