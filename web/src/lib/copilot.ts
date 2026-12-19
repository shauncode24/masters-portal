// The Copilot's data: status, chats and the streamed answer.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, ApiError, call } from './api'
import type { components } from './api-schema'
import { API_URL } from './config'
import { supabase } from './supabase'

export type CopilotStatus = components['schemas']['CopilotStatus']
export type Switches = components['schemas']['Switches']
export type Conversation = components['schemas']['Conversation']
export type ConversationDetail = components['schemas']['ConversationDetail']
export type Message = components['schemas']['Message']
export type Proposal = components['schemas']['Proposal']
export type Source = components['schemas']['Source']
export type InstantKind = components['schemas']['InstantIn']['kind']

export const SWITCHES: { key: keyof Switches; label: string; note: string }[] = [
  { key: 'academics', label: 'Academics', note: 'Marks, CGPA, test scores and ECTS' },
  { key: 'money', label: 'Money', note: 'Expenses, budget and funding' },
  { key: 'notes', label: 'My notes', note: 'Notes and project descriptions you wrote' },
]

/** What goes to the AI without any switch. The consent panel, Settings and the privacy policy all use this. */
export const ALWAYS_SENT =
  'your question and the last few messages of that chat, your university and programme names, requirements, deadlines, ' +
  'stages, offers, checklist, task titles and visa steps, and any text you paste to read requirements from'

export const NEVER_SENT =
  'Passport, date of birth, your name and contact details, recommender names, application numbers and uploaded files are never sent.'

export const useCopilotStatus = () =>
  useQuery({ queryKey: ['copilot', 'status'], queryFn: () => call(api.GET('/api/copilot/status')) })

export const useConversations = () =>
  useQuery({ queryKey: ['copilot', 'chats'], queryFn: () => call(api.GET('/api/copilot/conversations')) })

export const useConversation = (id: string | null) =>
  useQuery({
    queryKey: ['copilot', 'chat', id],
    enabled: !!id,
    queryFn: () =>
      call(api.GET('/api/copilot/conversations/{conversation_id}', { params: { path: { conversation_id: id! } } })),
  })

export function useCopilotSettings() {
  const queries = useQueryClient()
  return useMutation({
    mutationFn: (body: components['schemas']['SettingsIn']) => call(api.PUT('/api/copilot/settings', { body })),
    onSuccess: (status) => queries.setQueryData(['copilot', 'status'], status),
  })
}

export const timezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || undefined

/** The server found private details in what was typed, and did not send it. */
export class SensitiveError extends ApiError {
  constructor(
    message: string,
    readonly found: string,
    readonly cleaned: string,
  ) {
    super(409, 'sensitive', message)
  }
}

export type StreamEvent =
  | { type: 'start'; conversation_id: string }
  | { type: 'delta'; text: string }
  | { type: 'reset' }
  | { type: 'done'; message: Message; note?: string }
  | { type: 'error'; code: string; message: string }

/** Posts a question (or asks for the summary) and reports the answer as it arrives. */
export async function stream(
  path: '/api/copilot/messages' | '/api/copilot/summary',
  body: Record<string, unknown>,
  onEvent: (event: StreamEvent) => void,
  signal: AbortSignal,
) {
  const { data } = await supabase.auth.getSession()
  let response: Response
  try {
    response = await fetch(`${API_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session?.access_token}` },
      body: JSON.stringify(body),
      signal,
    })
  } catch (error) {
    if (signal.aborted) throw error
    throw new ApiError(0, 'unreachable', "Can't reach the server. Check your connection.")
  }
  if (!response.ok || !response.body) {
    if (response.status === 401) await supabase.auth.signOut({ scope: 'local' })
    const detail = ((await response.json().catch(() => null)) as { detail?: Record<string, string> } | null)?.detail
    if (detail?.code === 'sensitive') throw new SensitiveError(detail.message!, detail.found!, detail.cleaned!)
    throw new ApiError(response.status, detail?.code ?? 'error', detail?.message ?? 'Something went wrong. Try again.')
  }
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let held = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return
    held += decoder.decode(value, { stream: true })
    const parts = held.split('\n\n')
    held = parts.pop()!
    for (const part of parts) if (part.startsWith('data:')) onEvent(JSON.parse(part.slice(5)) as StreamEvent)
  }
}
