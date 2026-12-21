import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, call } from './api'
import { refreshAll } from './refresh'
import type { components } from './api-schema'

type Schemas = components['schemas']
export type Profile = Schemas['Profile']
export type Education = Schemas['EducationOut']
export type Semester = Schemas['SemesterOut']
export type TestRecord = Schemas['TestOut']
export type Experience = Schemas['ExperienceOut']
export type Doc = Schemas['Document']
export type Calc = Schemas['Calc']
export type Level = Education['level']
export type RecordType = Schemas['ConfirmIn']['record_type']

export const profileKey = ['profile']

export function useProfile() {
  return useQuery({
    queryKey: profileKey,
    queryFn: () => call(api.GET('/api/profile')),
    // Poll only while a document is being read.
    refetchInterval: (query) =>
      query.state.data?.documents.some((d) => d.extraction === 'queued') ? 2000 : false,
  })
}

/** A change to the profile. Every one returns the whole profile, recalculated. */
export function useProfileChange<T = void>(change: (input: T) => Promise<Profile>) {
  const queries = useQueryClient()
  return useMutation({
    mutationFn: change,
    onSuccess: (profile) => {
      queries.setQueryData(profileKey, profile)
      // A change here ticks checklists, tasks and the dashboard on the server.
      refreshAll(queries, ['profile'])
    },
  })
}

/** Forms hold text; the API converts it and treats an empty string as no value. */
export const asInput = (draft: unknown) => draft as never

export const text = (value: string | number | null | undefined) =>
  value === null || value === undefined ? '' : String(value)

/** Figures printed on a marksheet are kept to two decimals, as printed. */
export const twoPlaces = (value: string | null | undefined) =>
  value ? Number(value).toFixed(2) : null

/** Percentages, semester GPAs and CGPAs the app works out are given to three decimals. */
export const threePlaces = (value: string | null | undefined) =>
  value ? Number(value).toFixed(3) : null

/** A worked-out figure to three decimals; a printed one, where there is none, to two. */
export const workedOut = (calc: string | null | undefined, printed: string | null | undefined) =>
  calc ? threePlaces(calc) : twoPlaces(printed)

const MAX_BYTES = 20 * 1024 * 1024

/** Why a file cannot be uploaded, said before it is sent; null when it can. */
export function fileProblem(file: File): string | null {
  const name = file.name.toLowerCase()
  const known =
    file.type === 'application/pdf' ||
    file.type.startsWith('image/') ||
    /\.(pdf|jpe?g|png|webp|heic|heif)$/.test(name)
  if (!known) return `"${file.name}" is not a PDF or an image. Use a PDF, JPG, PNG, WebP or HEIC file.`
  if (file.size === 0) return `"${file.name}" is empty. Choose the file again.`
  if (file.size > MAX_BYTES) {
    const mb = (file.size / (1024 * 1024)).toFixed(1)
    return `"${file.name}" is ${mb} MB. The limit is 20 MB per file.`
  }
  return null
}

export function uploadDocument(file: File, slot: string, replaces?: string) {
  const problem = fileProblem(file)
  if (problem) return Promise.reject(new Error(problem))
  const form = new FormData()
  form.append('file', file)
  form.append('slot', slot)
  if (replaces) form.append('replaces', replaces)
  return call(
    api.POST('/api/documents', {
      body: asInput({}),
      bodySerializer: () => form,
    }),
  )
}
