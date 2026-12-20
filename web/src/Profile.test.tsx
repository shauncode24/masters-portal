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

const subject = {
  id: '00000000-0000-4000-8000-000000000002',
  code: null,
  name: 'English',
  marks: '80',
  maximum: '100',
  grade: null,
  counts: true,
}

const empty = {
  personal: {},
  educations: [
    {
      id: '00000000-0000-4000-8000-000000000003',
      level: 'school10',
      percentage_rule: 'all',
      printed_percentage: '90',
      gpa_label: 'SGPA',
      subjects: [subject],
      percentage: {
        value: '80',
        flags: [{ code: 'percentage_mismatch', message: 'Printed and computed differ.' }],
      },
    },
  ],
  semesters: [],
  cgpa: { value: null, flags: [] },
  grading_scale: [],
  tests: [],
  aps: {},
  experiences: [],
  provenance: [
    {
      record_type: 'subject',
      record_id: subject.id,
      field: 'marks',
      source: 'extracted',
      confirmed: false,
      document_id: '00000000-0000-4000-8000-000000000004',
      page: 1,
      valid: true,
    },
  ],
  documents: [],
  sections: [
    { key: 'school10', label: '10th standard', status: 'partial' },
    { key: 'sop', label: 'Other', status: 'empty' },
  ],
  uploads: [{ slot: 'school10', label: '10th marksheet', uploaded: false }],
}

const sent: { method: string; path: string; type: string; body: string }[] = []

beforeEach(() => {
  sent.length = 0
  vi.stubGlobal('scrollTo', () => {})
  vi.stubGlobal('fetch', async (request: Request) => {
    const path = new URL(request.url).pathname
    const type = request.headers.get('Content-Type') ?? ''
    const body = request.method === 'GET' ? '' : await request.clone().text()
    sent.push({ method: request.method, path, type, body })
    if (path === '/api/calendar/reminders') return Response.json([])
    return Response.json(path === '/api/me' ? me : empty)
  })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function open(path: string) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <SessionProvider>
        <RouterProvider router={createMemoryRouter([{ path: '*', element: <App /> }], { initialEntries: [path] })} />
      </SessionProvider>
    </QueryClientProvider>,
  )
}

describe('profile', () => {
  it('shows section progress and what is missing', async () => {
    open('/profile')
    expect(
      await screen.findByRole('link', { name: /10th\s*To check/ }, { timeout: 5000 }),
    ).toBeTruthy()
    fireEvent.click(screen.getAllByRole('link', { name: /Review queue/ })[0]!)
    expect(await screen.findByText('10th marksheet')).toBeTruthy()
    expect(screen.getByText('Missing')).toBeTruthy()
  })

  it('shows computed and printed figures and the mismatch', async () => {
    open('/profile/school10')
    expect(await screen.findByText('Printed and computed differ.')).toBeTruthy()
    expect(screen.getByText('80.00%')).toBeTruthy()
    expect(screen.getByText('90.00%')).toBeTruthy()
  })

  it('saves the rows as typed', async () => {
    open('/profile/school10')
    // A filled value reads as text until it is clicked.
    fireEvent.click(await screen.findByRole('button', { name: /^Edit Marks/ }))
    fireEvent.change(await screen.findByLabelText('Marks'), { target: { value: '82.5' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(sent.some((r) => r.method === 'PUT')).toBe(true))
    const save = sent.find((r) => r.method === 'PUT')!
    expect(save.path).toBe('/api/profile/education/school10')
    expect(JSON.parse(save.body).subjects).toEqual([
      expect.objectContaining({ id: subject.id, name: 'English', marks: '82.5' }),
    ])
  })

  it('uploads a chosen file for the section it was chosen in', async () => {
    open('/profile/school10')
    const input = await screen.findByTestId('file-input')
    fireEvent.change(input, {
      target: { files: [new File(['%PDF-'], 'marks.pdf', { type: 'application/pdf' })] },
    })

    await waitFor(() => expect(sent.some((r) => r.path === '/api/documents')).toBe(true))
    const upload = sent.find((r) => r.path === '/api/documents')!
    expect(upload.type).toContain('multipart/form-data')
    expect(upload.body).toContain('school10')
  })
})
