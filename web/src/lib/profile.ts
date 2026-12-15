import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, call } from './api'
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
      // Subjects and files feed the syllabus view.
      void queries.invalidateQueries({ queryKey: ['syllabus'] })
    },
  })
}

/** Forms hold text; the API converts it and treats an empty string as no value. */
export const asInput = (draft: unknown) => draft as never

export const text = (value: string | number | null | undefined) =>
  value === null || value === undefined ? '' : String(value)

/** Percentages and grade averages are read with two decimals. */
export const twoPlaces = (value: string | null | undefined) =>
  value ? Number(value).toFixed(2) : null

export function uploadDocument(file: File, slot: string, replaces?: string) {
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
