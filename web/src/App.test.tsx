import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from './App'
import { needsIosHint } from './lib/install'
import { SessionProvider } from './lib/session'

const auth = vi.hoisted(() => ({
  session: null as null | { access_token: string; user: { id: string } },
  level: { currentLevel: 'aal1', nextLevel: 'aal1' },
}))

vi.mock('./lib/supabase', () => ({
  linkError: null,
  supabase: {
    auth: {
      onAuthStateChange: (callback: (event: string, session: unknown) => void) => {
        callback('INITIAL_SESSION', auth.session)
        return { data: { subscription: { unsubscribe() {} } } }
      },
      getSession: async () => ({ data: { session: auth.session } }),
      signOut: async () => ({ error: null }),
      mfa: { getAuthenticatorAssuranceLevel: async () => ({ data: auth.level }) },
    },
  },
}))

const account = {
  user_id: '00000000-0000-4000-8000-000000000001',
  email: 'sam@example.test',
  display_name: null,
  role: 'user',
  preferences: { country: 'us', intake: {} },
  consent_required: false,
}

let me: typeof account
const profile = {
  personal: {},
  educations: [],
  semesters: [],
  cgpa: { value: null, flags: [] },
  grading_scale: [],
  tests: [],
  aps: {},
  experiences: [],
  provenance: [],
  documents: [],
  sections: [{ key: 'personal', label: 'Personal', status: 'empty' }],
  uploads: [],
}
const requests: { method: string; path: string; body: unknown; authorization: string | null }[] = []

beforeEach(() => {
  auth.session = { access_token: 'token', user: { id: account.user_id } }
  auth.level = { currentLevel: 'aal1', nextLevel: 'aal1' }
  me = structuredClone(account)
  requests.length = 0
  vi.stubGlobal('scrollTo', () => {})
  vi.stubGlobal('fetch', async (request: Request) => {
    const body = request.method === 'GET' ? undefined : await request.clone().json()
    const path = new URL(request.url).pathname
    requests.push({
      method: request.method,
      path,
      body,
      authorization: request.headers.get('Authorization'),
    })
    if (request.method === 'PATCH') me.preferences = { ...me.preferences, ...(body as object) }
    if (path === '/api/programmes') return Response.json({ programmes: [], pending: 0 })
    if (path === '/api/calendar/reminders') return Response.json([])
    return Response.json(path === '/api/profile' ? profile : me)
  })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function open(path: string) {
  const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={queries}>
      <SessionProvider>
        <RouterProvider router={createMemoryRouter([{ path: '*', element: <App /> }], { initialEntries: [path] })} />
      </SessionProvider>
    </QueryClientProvider>,
  )
}

describe('access', () => {
  it('sends a visitor without a session to sign in, and calls nothing', async () => {
    auth.session = null
    open('/finance')
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeTruthy()
    expect(requests).toEqual([])
  })

  it('asks for the two-factor code before showing anything', async () => {
    auth.level = { currentLevel: 'aal1', nextLevel: 'aal2' }
    open('/')
    expect(await screen.findByRole('heading', { name: 'Two-factor code' })).toBeTruthy()
    expect(screen.queryByRole('navigation', { name: 'Main' })).toBeNull()
  })

  it('asks for consent before showing anything', async () => {
    me.consent_required = true
    open('/')
    expect(await screen.findByRole('heading', { name: 'Before you start' })).toBeTruthy()
    expect(screen.queryByRole('navigation', { name: 'Main' })).toBeNull()
  })
})

describe('shell', () => {
  it('lists five phone tabs and the seven screens and the review queue in the sidebar', async () => {
    open('/')
    const tabs = await screen.findByRole('navigation', { name: 'Tabs' })
    expect(within(tabs).getAllByRole('link')).toHaveLength(5)
    const sidebar = screen.getByRole('navigation', { name: 'Main' })
    expect(within(sidebar).getAllByRole('link')).toHaveLength(8)
    expect(requests[0].authorization).toBe('Bearer token')
  })

  it('switches country at once and saves it', async () => {
    open('/universities')
    const germany = await screen.findByRole('button', { name: 'Germany' })
    expect(germany.getAttribute('aria-pressed')).toBe('false')

    fireEvent.click(germany)

    expect(await screen.findByText('No programmes in Germany yet')).toBeTruthy()
    await waitFor(() =>
      expect(requests).toContainEqual(
        expect.objectContaining({ method: 'PATCH', path: '/api/me', body: { country: 'de' } }),
      ),
    )
  })
})

describe('theme', () => {
  it('switches between light and dark and remembers the choice', async () => {
    open('/')
    // On a phone the switch sits in the account menu.
    fireEvent.click((await screen.findAllByRole('button', { name: /^Menu for/ })).at(-1)!)
    fireEvent.click(screen.getByRole('button', { name: 'Switch to dark mode' }))
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(localStorage.getItem('theme')).toBe('dark')

    fireEvent.click(screen.getByRole('button', { name: 'Switch to light mode' }))
    expect(document.documentElement.dataset.theme).toBe('light')
    localStorage.clear()
  })
})

describe('install hint', () => {
  const iphone = { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)', maxTouchPoints: 5 }

  it('shows only in an iOS browser that has not installed the app', () => {
    expect(needsIosHint(iphone, false)).toBe(true)
    expect(needsIosHint({ ...iphone, standalone: true }, false)).toBe(false)
    expect(needsIosHint(iphone, true)).toBe(false)
    expect(needsIosHint({ userAgent: 'Mozilla/5.0 (Windows NT 10.0)', maxTouchPoints: 0 }, false))
      .toBe(false)
    expect(needsIosHint({ userAgent: 'Mozilla/5.0 (Macintosh)', maxTouchPoints: 5 }, false)).toBe(
      true,
    )
  })
})
