import createClient, { type Middleware } from 'openapi-fetch'
import type { components, paths } from './api-schema'
import { API_URL } from './config'
import { announce } from './saved'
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
    /** For `wrong_country`: the country the record belongs to. */
    readonly country?: Country,
    /** What is wrong with each field the server named, by its name in the request. */
    readonly fields: Record<string, string> = {},
  ) {
    super(message)
  }
}

const authorise: Middleware = {
  async onRequest({ request }) {
    // So "today", days left and overdue follow this device and not the server.
    request.headers.set('X-Timezone', Intl.DateTimeFormat().resolvedOptions().timeZone)
    const { data } = await supabase.auth.getSession()
    if (data.session) request.headers.set('Authorization', `Bearer ${data.session.access_token}`)
    return request
  },
  async onResponse({ request, response }) {
    if (response.ok) announce(request)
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
  const known = detail as { code?: string; message?: string; country?: Country } | undefined
  throw new ApiError(
    result.response.status,
    known?.code ?? 'error',
    known?.message ?? fallbackMessage(result.response.status, detail),
    known?.country,
    result.response.status === 422 && Array.isArray(detail) ? fieldProblems(detail as Problem[]) : {},
  )
}

const fieldName = (problem: Problem) => {
  const found = [...(problem.loc ?? [])].reverse().find((part) => typeof part === 'string' && part !== 'body')
  return typeof found === 'string' ? found : undefined
}

function fieldProblems(problems: Problem[]) {
  const out: Record<string, string> = {}
  for (const problem of problems) {
    const name = fieldName(problem)
    if (name) out[name] ??= describeProblem(problem)
  }
  return out
}

/** The server's complaint about each field, for showing under it. */
export const fieldErrors = (error: unknown): Record<string, string> => (error instanceof ApiError ? error.fields : {})

/** Names the person would use for the fields the API validates. */
const FIELD_NAMES: Record<string, string> = {
  legal_name: 'Legal name',
  preferred_name: 'Preferred name',
  date_of_birth: 'Date of birth',
  contact_email: 'Email',
  residence_country: 'Country of residence',
  passport_number: 'Passport number',
  passport_issue_date: 'Passport issue date',
  passport_expiry_date: 'Passport expiry date',
  end_year: 'Year',
  start_year: 'Start year',
  printed_percentage: 'Printed percentage',
  printed_gpa: 'Printed SGPI',
  printed_cgpa: 'Printed CGPA',
  total_semesters: 'Number of semesters',
  best_n: 'Number of subjects that count',
  test_date: 'Test date',
  expiry_date: 'Expiry date',
  score: 'Score',
  certificate_number: 'Certificate number',
  applied_on: 'Applied on',
  issued_on: 'Issued on',
  title: 'Name',
  organisation: 'Organisation',
  role: 'Role',
  employment_type: 'Type',
  start_date: 'From date',
  end_date: 'To date',
  description: 'Description',
  outcomes: 'Outcomes',
  readme: 'README',
  links: 'Link',
  min_gpa: 'Minimum grade',
  pass_grade: 'Lowest passing grade',
  fee_amount: 'Application fee',
  tuition_amount: 'Tuition',
  living_cost_monthly: 'Living costs',
  funds_proof_amount: 'Proof of funds',
  duration_months: 'Duration',
  study_field: 'Field of study',
  budget_amount: 'Budget',
  budget_currency: 'Currency',
  display_name: 'Name',
}

const humanise = (name: string) => {
  const spaced = name.replace(/_/g, ' ')
  return spaced.charAt(0).toUpperCase() + spaced.slice(1)
}

interface Problem {
  loc?: (string | number)[]
  type?: string
  msg?: string
  ctx?: Record<string, unknown>
}

/** One validation problem from the API, said the way a person would say it. */
function describeProblem(problem: Problem): string {
  const field = fieldName(problem)
  const named = field ? (FIELD_NAMES[field] ?? humanise(field)) : 'A value'
  const ctx = problem.ctx ?? {}
  switch (problem.type) {
    case 'missing':
    case 'string_too_short':
      return `${named} is required.`
    case 'string_too_long':
      return `${named} is too long (at most ${ctx.max_length} characters).`
    case 'string_pattern_mismatch':
      return field === 'links'
        ? 'The link is not a web address. Use something like https://github.com/you/project.'
        : `${named} is not in the expected form.`
    case 'date_parsing':
    case 'date_from_datetime_parsing':
    case 'date_type':
      return `${named} is not a valid date. Pick it from the calendar or type it as day-month-year.`
    case 'int_parsing':
    case 'int_from_float':
    case 'decimal_parsing':
    case 'decimal_type':
    case 'float_parsing':
      return `${named} must be a number.`
    case 'greater_than_equal':
    case 'greater_than':
      return `${named} must be at least ${ctx.ge ?? ctx.gt}.`
    case 'less_than_equal':
    case 'less_than':
      return `${named} must be at most ${ctx.le ?? ctx.lt}.`
    case 'literal_error':
    case 'enum':
      return `${named}: choose one of the options.`
    case 'too_long':
      return `${named} has too many entries (at most ${ctx.max_length}).`
    case 'extra_forbidden':
      return 'This page and the server are out of step. Reload the page and try again.'
    default:
      return problem.msg ? `${named}: ${problem.msg}` : `${named} is not valid.`
  }
}

/** For an error the API gave no message for, from its status or its validation details. */
function fallbackMessage(status: number, detail: unknown): string {
  if (status === 422 && Array.isArray(detail) && detail.length > 0) {
    const messages = [...new Set((detail as Problem[]).slice(0, 3).map(describeProblem))]
    return messages.join(' ')
  }
  switch (status) {
    case 400:
      return 'The server could not understand that request. Reload the page and try again.'
    case 403:
      return 'You do not have access to that.'
    case 404:
      return 'That item no longer exists. Reload the page to see what is there now.'
    case 409:
      return 'That clashes with something already saved. Reload the page and check.'
    case 413:
      return 'That file is too large. The limit is 20 MB per file.'
    case 422:
      return 'Some of the values are not valid. Check each field and try again.'
    case 429:
      return 'Too many attempts. Wait a minute and try again.'
    default:
      return status >= 500
        ? 'The server had a problem, not you. Try again in a moment.'
        : 'Something went wrong. Try again.'
  }
}
