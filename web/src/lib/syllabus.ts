// Syllabus sections: types and queries.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, call } from './api'
import type { components } from './api-schema'

type Schemas = components['schemas']
export type Overview = Schemas['SyllabusOverview']
export type Section = Schemas['SyllabusSection']
export type SectionDetail = Schemas['SyllabusSectionDetail']
export type Block = SectionDetail['blocks'][number]
export type CourseRow = Schemas['CourseRow']
export type Area = Schemas['AreaOut']

export const syllabusKey = ['syllabus']

export function useAreaChoices() {
  return useQuery({
    queryKey: [...syllabusKey, 'areas'],
    queryFn: () => call(api.GET('/api/syllabus/areas')),
    staleTime: Infinity,
  })
}

export function useSyllabus() {
  return useQuery({
    queryKey: syllabusKey,
    queryFn: () => call(api.GET('/api/syllabus')),
    // Poll only while a file is being split.
    refetchInterval: (query) =>
      query.state.data?.files.some((f) => f.extraction === 'queued') ? 2000 : false,
  })
}

export function useSection(id: string, enabled: boolean) {
  return useQuery({
    queryKey: [...syllabusKey, 'section', id],
    queryFn: () =>
      call(api.GET('/api/syllabus/sections/{section_id}', { params: { path: { section_id: id } } })),
    enabled,
  })
}

/** A decision on one section. Each returns the whole overview, recalculated. */
export function useLink() {
  const queries = useQueryClient()
  return useMutation({
    mutationFn: ({ id, courseId }: { id: string; courseId: string | null }) =>
      call(
        api.PUT('/api/syllabus/sections/{section_id}/link', {
          params: { path: { section_id: id } },
          body: { course_id: courseId },
        }),
      ),
    onSuccess: (overview) => queries.setQueryData(syllabusKey, overview),
  })
}

export function useConfirm() {
  const queries = useQueryClient()
  return useMutation({
    mutationFn: (id: string) =>
      call(
        api.POST('/api/syllabus/sections/{section_id}/confirm', {
          params: { path: { section_id: id } },
        }),
      ),
    onSuccess: (overview) => queries.setQueryData(syllabusKey, overview),
  })
}

export function useRemoveSection() {
  const queries = useQueryClient()
  return useMutation({
    mutationFn: (id: string) =>
      call(api.DELETE('/api/syllabus/sections/{section_id}', { params: { path: { section_id: id } } })),
    onSuccess: (overview) => queries.setQueryData(syllabusKey, overview),
  })
}

export const courseLabel = (c: { code: string | null; name: string | null; semester?: number | null }) =>
  [c.code, c.name].filter(Boolean).join(' · ') || 'Unnamed subject'
