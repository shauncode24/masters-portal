import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from './App'
import { SessionProvider } from './lib/session'

vi.mock('./lib/supabase', () => {
  const session = { access_token: 'token', user: { id: 'u' } }
  return {
    linkError: null,
    supabase: {
      auth: {
        onAuthStateChange: (callback: (event: string, value: unknown) => void) => {
          callback('INITIAL_SESSION', session)
          return { data: { subscription: { unsubscribe() {} } } }
        },
        getSession: async () => ({ data: { session } }),
        signOut: async () => ({ error: null }),
        mfa: {
          getAuthenticatorAssuranceLevel: async () => ({
            data: { currentLevel: 'aal1', nextLevel: 'aal1' },
          }),
        },
      },
    },
  }
})

const me = {
  user_id: '00000000-0000-4000-8000-000000000001',
  email: 'sam@example.test',
  display_name: null,
  role: 'user',
  preferences: { country: 'us', intake: {} },
  consent_required: false,
}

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
  sections: [{ key: 'syllabus', label: 'Syllabus', status: 'partial' }],
  uploads: [],
}

const course = (id: string, code: string, name: string, status: string, sections: string[]) => ({
  id,
  semester: 1,
  code,
  name,
  credits: '4',
  status,
  section_ids: sections,
})

const section = (id: string, over: object) => ({
  id,
  document_id: 'd1',
  document_title: 'Booklet',
  code: 'MA102',
  title: 'Engineering Mathematics II',
  page_start: 3,
  page_end: 4,
  status: 'suggested',
  method: 'code',
  score: '0.6',
  course_id: null,
  suggested_course_id: 'c2',
  decided: false,
  excerpt: 'Linear algebra',
  length: 14,
  ...over,
})

const overview = {
  files: [{ id: 'd1', title: 'Booklet', extraction: 'done', note: '2 sections found', sections: 2 }],
  sections: [
    section('s1', { code: 'CS101', title: 'Data Structures', status: 'auto', course_id: 'c1', suggested_course_id: null }),
    section('s2', {}),
  ],
  courses: [
    course('c1', 'CS101', 'Data Structures', 'covered', ['s1']),
    course('c2', 'MA102', 'Advanced Calculus', 'to_confirm', []),
    course('c3', 'PH100', 'Physics Lab', 'missing', []),
  ],
  areas: [],
  counts: { sections: 2, linked: 1, to_confirm: 1, unmatched: 0, courses: 3, courses_covered: 1, courses_missing: 1 },
}

const sent: { method: string; path: string }[] = []

beforeEach(() => {
  sent.length = 0
  vi.stubGlobal('scrollTo', () => {})
  vi.stubGlobal('fetch', async (request: Request) => {
    const path = new URL(request.url).pathname
    sent.push({ method: request.method, path })
    if (path === '/api/calendar/reminders') return Response.json([])
    if (path === '/api/me') return Response.json(me)
    if (path === '/api/profile') return Response.json(profile)
    if (path.endsWith('/confirm')) {
      return Response.json({
        ...overview,
        sections: [overview.sections[0], { ...overview.sections[1], status: 'confirmed', course_id: 'c2', decided: true }],
      })
    }
    return Response.json(overview)
  })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

// jsdom has no dialogs; marking it open is enough to reach what is inside.
HTMLDialogElement.prototype.showModal = function () {
  this.open = true
}

describe('syllabus', () => {
  it('asks before linking a suggestion, and flags a subject with no syllabus', async () => {
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <SessionProvider>
          <RouterProvider router={createMemoryRouter([{ path: '*', element: <App /> }], { initialEntries: ['/profile/syllabus'] })} />
        </SessionProvider>
      </QueryClientProvider>,
    )
    expect(await screen.findByText('Needs your confirmation', {}, { timeout: 5000 })).toBeTruthy()
    // The suggestion names the subject it would link to; nothing has been sent yet.
    expect(screen.getAllByText(/Advanced Calculus/).length).toBeGreaterThan(0)
    expect(sent.some((r) => r.method === 'POST')).toBe(false)
    expect(screen.getByText('No syllabus')).toBeTruthy()
    // A section already linked is not listed for checking.
    expect(screen.queryByRole('button', { name: 'Delete CS101 · Data Structures' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Add syllabus' }))
    expect(screen.getByRole('textbox', { name: 'Syllabus text' })).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Yes, that subject' }))
    await waitFor(() =>
      expect(sent.some((r) => r.method === 'POST' && r.path === '/api/syllabus/sections/s2/confirm')).toBe(true),
    )
    await waitFor(() => expect(screen.queryByText('Needs your confirmation')).toBeNull())
  })
})
