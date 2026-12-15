import createClient, { type Middleware } from 'openapi-fetch'
import type { components, paths } from './api-schema'
import { API_URL } from './config'
import { supabase } from './supabase'

export type Me = components['schemas']['Me']
export type MeUpdate = components['schemas']['MeUpdate']
export type Job = components['schemas']['Job']
export type Country = Me['preferences']['country']

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message)
  }
}

const authorise: Middleware = {
  async onRequest({ request }) {
    const { data } = await supabase.auth.getSession()
    if (data.session) request.headers.set('Authorization', `Bearer ${data.session.access_token}`)
    return request
  },
  async onResponse({ response }) {
    // The server no longer accepts this session, so drop it here too.
    if (response.status === 401) await supabase.auth.signOut({ scope: 'local' })
  },
}

export const api = createClient<paths>({
  baseUrl: API_URL,
  // Looked up on each request, so tests can stand in for the network.
  fetch: (request) => globalThis.fetch(request),
})
api.use(authorise)

interface Result<T> {
  data?: T
  error?: unknown
  response: Response
}

/** Returns the body of a successful call, or throws an ApiError worth showing. */
export async function call<T>(request: Promise<Result<T>>): Promise<T> {
  let result: Result<T>
  try {
    result = await request
  } catch {
    throw new ApiError(0, 'unreachable', "Can't reach the server. Check your connection.")
  }
  if (result.response.ok) return result.data as T

  const detail = (result.error as { detail?: unknown } | undefined)?.detail
  const known = detail as { code?: string; message?: string } | undefined
  throw new ApiError(
    result.response.status,
    known?.code ?? 'error',
    known?.message ??
      (result.response.status === 422
        ? 'Check the values you entered.'
        : 'Something went wrong. Try again.'),
  )
}
