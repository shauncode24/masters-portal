// Universities, applications, tasks and the calendar: types, queries and small helpers.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError, api, call } from './api'
import { useAccount } from './me'
import { useRefreshAll } from './refresh'
import type { components } from './api-schema'

type Schemas = components['schemas']
export type ProgrammeRow = Schemas['ProgrammeRow']
export type ProgrammeDetail = Schemas['ProgrammeDetail']
export type ProgrammeIn = Schemas['ProgrammeIn']
export type RequirementIn = Schemas['RequirementIn']
export type RequirementOut = Schemas['RequirementOut']
export type ApplicationIn = Schemas['ApplicationIn']
export type OfferIn = Schemas['OfferIn']
export type OfferOut = Schemas['OfferOut']
export type Task = Schemas['TaskOut']
export type TaskIn = Schemas['TaskIn']
export type CalendarItem = Schemas['CalendarItem']
export type Summary = Schemas['Summary']
export type Reminder = Schemas['Reminder']
export type Activity = Schemas['ActivityOut']
export type VisaList = Schemas['VisaList']
export type VisaItem = Schemas['VisaItemOut']
export type SearchGroup = Schemas['SearchGroup']
export type Referee = Schemas['RefereeOut']
export type AcceptPlan = Schemas['AcceptPlan']
export type MovePlan = Schemas['MovePlan']
export type Fit = Schemas['ProfileFit']
export type Status = ProgrammeRow['status']
export type Verdict = RequirementOut['verdict']
export type Category = Task['category']

export const STAGES: { value: Status; label: string; hint: string }[] = [
  { value: 'interested', label: 'Interested', hint: 'On your radar' },
  { value: 'shortlisted', label: 'Shortlisted', hint: 'You plan to apply' },
  { value: 'researching', label: 'Researching', hint: 'Reading requirements' },
  { value: 'preparing', label: 'Applying', hint: 'Preparing documents' },
  { value: 'submitted', label: 'Applied', hint: 'Application sent' },
  { value: 'under_review', label: 'Under review', hint: 'Waiting for a decision' },
  { value: 'decision', label: 'Decision received', hint: 'Admitted, waitlisted or rejected' },
  { value: 'enrolled', label: 'Enrolled', hint: 'You accepted and will go' },
  { value: 'archived', label: 'Archived', hint: 'No longer pursued' },
]
export const stageName = (status: Status) => STAGES.find((s) => s.value === status)!.label

export type Outcome = NonNullable<ProgrammeRow['outcome']>
export const OUTCOMES: Record<Outcome, string> = { admitted: 'Admitted', waitlisted: 'Waitlisted', rejected: 'Rejected' }

/** What to call the stage: once a decision is in, the decision itself. */
export const stageLabel = (status: Status, outcome?: ProgrammeRow['outcome']) =>
  status === 'decision' && outcome ? OUTCOMES[outcome] : stageName(status)

/** Once submitted, a deadline no longer needs action. */
export const SETTLED: Status[] = ['submitted', 'under_review', 'decision', 'enrolled', 'archived']

export const CATEGORIES: { value: Category; label: string }[] = [
  { value: 'application', label: 'Application' },
  { value: 'document', label: 'Document' },
  { value: 'test', label: 'Test' },
  { value: 'lor', label: 'Recommendation letter' },
  { value: 'fee', label: 'Fee' },
  { value: 'visa', label: 'Visa' },
  { value: 'accommodation', label: 'Accommodation' },
  { value: 'travel', label: 'Travel' },
  { value: 'other', label: 'Other' },
]
export const categoryName = (value: Category) => CATEGORIES.find((c) => c.value === value)!.label

export const DOC_KINDS = [
  { value: 'sop', label: 'Statement of purpose' },
  { value: 'cv', label: 'CV / resume' },
  { value: 'transcripts', label: 'Transcripts' },
  { value: 'degree_certificate', label: 'Degree certificate' },
  { value: 'lor', label: 'Recommendation letters' },
  { value: 'passport', label: 'Passport' },
  { value: 'aps', label: 'APS certificate' },
  { value: 'language_scores', label: 'Language scores' },
  { value: 'motivation_letter', label: 'Motivation letter' },
  { value: 'portfolio', label: 'Portfolio' },
  { value: 'writing_sample', label: 'Writing sample' },
  { value: 'other', label: 'Something else' },
] as const

export const DOC_STATUS = [
  { value: 'not_started', label: 'Not started' },
  { value: 'drafted', label: 'Drafted' },
  { value: 'final', label: 'Final' },
] as const

export const DOC_SUBMISSION = [
  { value: 'not_submitted', label: 'Not submitted' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'accepted', label: 'Accepted' },
] as const

export const LOR_STATUS = [
  { value: 'to_ask', label: 'To ask' },
  { value: 'requested', label: 'Requested' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'declined', label: 'Declined' },
] as const

export const FUNDING_KINDS = [
  { value: 'scholarship', label: 'Scholarship' },
  { value: 'assistantship', label: 'Assistantship (RA / TA)' },
  { value: 'fellowship', label: 'Fellowship' },
  { value: 'other', label: 'Other' },
] as const

export const FUNDING_STATUS = [
  { value: 'considering', label: 'Considering' },
  { value: 'applying', label: 'Applying' },
  { value: 'applied', label: 'Applied' },
  { value: 'awarded', label: 'Awarded' },
  { value: 'rejected', label: 'Rejected' },
] as const

export const FIT_KINDS = [
  { value: 'core_course', label: 'Core courses', one: 'Core course' },
  { value: 'elective', label: 'Electives', one: 'Elective' },
  { value: 'research_group', label: 'Research groups', one: 'Research group' },
  { value: 'lab', label: 'Labs', one: 'Lab' },
  { value: 'professor', label: 'Professors', one: 'Professor' },
] as const

export const GPA_SCALES = [
  { value: '4', label: '4.0 scale (US GPA)' },
  { value: '10', label: '10-point scale' },
  { value: '100', label: 'Percentage' },
  { value: 'de', label: 'German scale (1.0 best, 4.0 pass)' },
] as const

export const POLICIES = [
  { value: 'required', label: 'Required' },
  { value: 'optional', label: 'Optional' },
  { value: 'not_accepted', label: 'Not accepted' },
] as const
export const policyLabel = (value: string | null | undefined) =>
  POLICIES.find((p) => p.value === value)?.label ?? 'Not checked yet'

export const DOCUMENTS = [
  { value: 'school10', label: '10th marksheet' },
  { value: 'school12', label: '12th marksheet' },
  { value: 'transcripts', label: 'Semester marksheets' },
  { value: 'syllabus', label: 'Syllabus' },
  { value: 'aps', label: 'APS certificate' },
  { value: 'sop', label: 'Statement of purpose' },
  { value: 'lor', label: 'Recommendation letters' },
  { value: 'passport', label: 'Passport' },
]

export const programmesKey = ['programmes']
export const tasksKey = ['tasks']
export const summaryKey = ['summary']

/** Only the country the toggle is on is returned, so the toggle is part of the key. */
export function useProgrammes() {
  const country = useAccount().preferences.country
  return useQuery({
    queryKey: [...programmesKey, country],
    queryFn: () => call(api.GET('/api/programmes')),
  })
}

export function useProgramme(id: string) {
  return useQuery({
    queryKey: ['programme', id],
    queryFn: () => call(api.GET('/api/programmes/{programme_id}', { params: { path: { programme_id: id } } })),
  })
}

export function useCompare(ids: string[]) {
  return useQuery({
    queryKey: ['compare', ids],
    queryFn: () => call(api.GET('/api/programmes/compare', { params: { query: { ids } } })),
    enabled: ids.length > 1,
  })
}

export function useTasks() {
  return useQuery({ queryKey: tasksKey, queryFn: () => call(api.GET('/api/tasks')) })
}

export function useSummary() {
  return useQuery({ queryKey: summaryKey, queryFn: () => call(api.GET('/api/planner/summary')) })
}

export function useCalendar(
  start: string,
  end: string,
  filters: { university_id?: string; application_id?: string; category?: Category },
) {
  const country = useAccount().preferences.country
  return useQuery({
    queryKey: ['calendar', start, end, filters, country],
    queryFn: () => call(api.GET('/api/calendar', { params: { query: { start, end, ...filters } } })),
  })
}

export function useReminders() {
  return useQuery({
    queryKey: ['reminders'],
    queryFn: () => call(api.GET('/api/calendar/reminders')),
    refetchInterval: 60_000,
  })
}

/** Anything about programmes or tasks changed, so every view of them is stale. */
export const useRefresh = useRefreshAll

/** A change that returns the updated programme. */
export function useProgrammeChange<T>(change: (input: T) => Promise<ProgrammeDetail>) {
  const queries = useQueryClient()
  const refresh = useRefresh()
  return useMutation({
    mutationFn: change,
    onSuccess: (programme) => {
      queries.setQueryData(['programme', programme.id], programme)
      refresh()
    },
  })
}

export function useAction<T, R = unknown>(action: (input: T) => Promise<R>) {
  const refresh = useRefresh()
  return useMutation({ mutationFn: action, onSuccess: refresh })
}

export function useActivity(programmeId?: string) {
  return useQuery({
    queryKey: ['activity', programmeId ?? 'all'],
    queryFn: () => call(api.GET('/api/activity', { params: { query: { programme_id: programmeId } } })),
  })
}

export function useReferees() {
  return useQuery({ queryKey: ['referees'], queryFn: () => call(api.GET('/api/referees')) })
}

export function useVisa() {
  const country = useAccount().preferences.country
  return useQuery({ queryKey: ['visa', country], queryFn: () => call(api.GET('/api/visa')) })
}

export function useSearch(q: string) {
  const country = useAccount().preferences.country
  return useQuery({
    queryKey: ['search', q, country],
    queryFn: () => call(api.GET('/api/search', { params: { query: { q } } })),
    enabled: q.trim().length >= 2,
  })
}

// Dates -------------------------------------------------------------------------------------------

/** "2027-01-15" as a local date, so no time zone shifts it. */
export function parseDay(iso: string) {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function isoDay(date: Date) {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export const formatDay = (iso: string | null | undefined) =>
  iso
    ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(parseDay(iso))
    : '—'

export function formatMoney(amount: string | null | undefined, currency: string) {
  if (amount === null || amount === undefined) return null
  return new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 0 }).format(Number(amount))
}

const PERIOD = { year: '/ yr', semester: '/ sem', total: 'total' } as const
export const FUNDING_PERIOD = { month: '/ month', semester: '/ sem', year: '/ yr', total: 'total' } as const
export const periodLabel = (period: ProgrammeRow['tuition_period']) => PERIOD[period]

/** Days between today and a date, as words. */
export function daysWords(days: number) {
  if (days < 0) return `${-days} ${days === -1 ? 'day' : 'days'} ago`
  if (days === 0) return 'Today'
  return days === 1 ? 'Tomorrow' : `in ${days} days`
}

export type Cost = NonNullable<ProgrammeDetail['cost']>
export type Funding = ProgrammeDetail['funding'][number]
export type FitItem = ProgrammeDetail['fit_items'][number]
export type DocumentItem = ProgrammeDetail['documents'][number]
export type Recommender = ProgrammeDetail['recommenders'][number]

/** Marking an application as sent with things still open: the server lists them and we ask once. */
export async function confirmingSubmit<T>(send: (confirmed?: boolean) => Promise<T>): Promise<T> {
  try {
    return await send()
  } catch (error) {
    if (error instanceof ApiError && error.code === 'not_ready' && window.confirm(`${error.message}\n\nMark it as submitted anyway?`)) {
      return send(true)
    }
    throw error
  }
}
