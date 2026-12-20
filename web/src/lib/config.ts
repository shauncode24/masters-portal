// Kept equal to api/app/config.py by a test.
export const PRIVACY_POLICY_VERSION = 'draft-3'
export const AI_CONSENT_VERSION = '1'

export const SUPABASE_URL: string = import.meta.env.VITE_SUPABASE_URL ?? ''
export const SUPABASE_PUBLISHABLE_KEY: string = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? ''
export const API_URL: string = import.meta.env.VITE_API_URL ?? ''

/** Empty turns the bot check off, for local development. */
export const TURNSTILE_SITE_KEY: string = import.meta.env.VITE_TURNSTILE_SITE_KEY ?? ''

/**
 * Hides the sign-up form. This is only what the screen shows: the switch that actually
 * blocks new accounts is in the Supabase Auth settings.
 */
export const SIGNUP_ENABLED = import.meta.env.VITE_SIGNUP_ENABLED === 'true'
export const APP_NAME = 'Departure'
export const APP_TAGLINE = 'From your first marksheet to your boarding pass.'
