// Universities, applications, tasks and the calendar: types, queries and small helpers.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, call } from './api'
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
export type Status = ProgrammeRow['status']
export type Verdict = RequirementOut['verdict']
export type Category = Task['category']

export const STAGES: { value: Status; label: string }[] = [
  { value: 'interested', label: 'Interested' },
  { value: 'shortlisted', label: 'Shortlisted' },
  { value: 'researching', label: 'Researching' },
  { value: 'preparing', label: 'Preparing' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'under_review', label: 'Under review' },
  { value: 'decision', label: 'Decision received' },
  { value: 'archived', label: 'Archived' },
]
export const stageName = (status: Status) => STAGES.find((s) => s.value === status)!.label

/** Once submitted, a deadline no longer needs action. */
export const SETTLED: Status[] = ['submitted', 'under_review', 'decision', 'archived']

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

export function useProgrammes(country?: 'us' | 'de') {
  return useQuery({
    queryKey: [...programmesKey, country ?? 'all'],
    queryFn: () => call(api.GET('/api/programmes', { params: { query: { country } } })),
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
  filters: { country?: 'us' | 'de'; university_id?: string; application_id?: string; category?: Category },
) {
  return useQuery({
    queryKey: ['calendar', start, end, filters],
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
export function useRefresh() {
  const queries = useQueryClient()
  return () => {
    for (const key of [programmesKey, ['programme'], ['compare'], tasksKey, summaryKey, ['calendar'], ['reminders']]) {
      void queries.invalidateQueries({ queryKey: key })
    }
  }
}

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
export const periodLabel = (period: ProgrammeRow['tuition_period']) => PERIOD[period]
