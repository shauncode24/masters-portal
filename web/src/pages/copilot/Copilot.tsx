// The Copilot: instant answers from the records, and AI answers when it is switched on.
import { useQueryClient } from '@tanstack/react-query'
import { MessageSquare, Plus, Send, Square, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { COMPACT, headButton, PageHead, Panel } from '../../components/layout'
import { Modal } from '../../components/Modal'
import { Button, controlClass, ErrorState, Loading, Notice } from '../../components/ui'
import { api, ApiError, call } from '../../lib/api'
import {
  SensitiveError, stream, SWITCHES, timezone, useConversation, useConversations, useCopilotStatus,
  NEVER_SENT, type CopilotStatus, type InstantKind, type Message, type Source,
} from '../../lib/copilot'
import { countryName } from '../../lib/countries'
import { useAccount } from '../../lib/me'
import { useProgrammes } from '../../lib/planner'
import { CHATS, useSidebar } from '../../lib/useSidebar'
import { useWide } from '../../lib/useWide'
import { Answer } from './Answer'
import { ProposalCard } from './Cards'
import { Consent, Switches } from './Sharing'
import { SidePanel } from './SidePanel'
import { Typed } from './Typed'

const INSTANT: { kind: InstantKind; label: string }[] = [
  { kind: 'due', label: 'Due this month' },
  { kind: 'missing', label: 'Missing for my applications' },
  { kind: 'budget', label: 'Spend against budget' },
  { kind: 'visa', label: 'Visa steps left' },
]
/** What the AI can be asked in an empty chat; the first two show at once. */
const SUGGESTIONS = [
  'What should I do first?',
  'Do I meet the requirements?',
  'Remind me to ask for my recommendation letter next Friday',
  'Add MS Computer Science at Arizona State University, Fall 2027',
]

const chip =
  'inline-flex min-h-11 items-center rounded-full border border-border-strong bg-surface px-3 text-[13px] font-medium hover:bg-surface-muted disabled:opacity-50 lg:min-h-9'
const ASKED = 'ml-auto w-fit max-w-[85%] rounded-2xl bg-accent/12 px-3 py-2 break-words whitespace-pre-wrap'
const ANSWERED = 'mr-auto w-fit max-w-[92%] space-y-2 rounded-2xl border border-border bg-surface-muted px-3 py-2'

function ChatList({ active, open }: { active: string | null; open: (id: string | null) => void }) {
  const chats = useConversations()
  const queries = useQueryClient()
  async function remove(id: string, title: string) {
    if (!window.confirm(`Delete the chat “${title}”?`)) return
    await call(api.DELETE('/api/copilot/conversations/{conversation_id}', { params: { path: { conversation_id: id } } }))
    if (id === active) open(null)
    await queries.invalidateQueries({ queryKey: ['copilot', 'chats'] })
  }
  return (
    <Panel title="Chats">
      {!chats.data?.length && <p className="text-xs text-text-muted">No chats yet.</p>}
      <ul className="-m-1 max-h-80 overflow-y-auto">
        {chats.data?.map((c) => (
          <li key={c.id} className="flex items-center gap-1">
            <button
              type="button"
              aria-current={c.id === active ? 'true' : undefined}
              onClick={() => open(c.id)}
              className={`min-h-11 min-w-0 flex-1 truncate rounded-md px-2 text-left text-[13px] lg:min-h-9 ${c.id === active ? 'bg-surface-muted font-semibold' : 'hover:bg-surface-muted'}`}
            >
              {c.title}
            </button>
            <button
              type="button"
              aria-label={`Delete ${c.title}`}
              onClick={() => void remove(c.id, c.title)}
              className="flex size-9 shrink-0 items-center justify-center rounded-md text-text-muted hover:text-danger"
            >
              <Trash2 aria-hidden className="size-3.5" />
            </button>
          </li>
        ))}
      </ul>
    </Panel>
  )
}

function SharingPanel({ status }: { status: CopilotStatus }) {
  if (!status.allowed || !status.consented) return null
  return (
    <Panel title="Shared with the AI" note={`${status.remaining} of ${status.daily_limit} requests left today.`}>
      <Switches status={status} />
    </Panel>
  )
}

/** "What the AI saw": in plain words first, then the exact text that left the server. */
function Sent({ id, question, sources, onClose }: { id: string; question: string; sources: Source[]; onClose: () => void }) {
  const [state, setState] = useState<{ messages?: Record<string, unknown>[]; error?: string }>({})
  useEffect(() => {
    call(api.GET('/api/copilot/messages/{message_id}/sent', { params: { path: { message_id: id } } }))
      .then((data) => setState({ messages: data.messages as Record<string, unknown>[] }))
      .catch((error: Error) => setState({ error: error.message }))
  }, [id])
  return (
    <Modal label="What the AI saw" dirty={false} onClose={onClose} className="">
      {(close) => (
        <div className="flex max-h-[85dvh] flex-col">
          <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
            <h2 className="font-serif text-base font-medium">What the AI saw</h2>
            <button type="button" onClick={close} className={headButton('outline')}>Close</button>
          </div>
          <div className="space-y-3 overflow-y-auto p-4">
            {state.error && <Notice tone="danger">{state.error}</Notice>}
            {!state.messages && !state.error && <Loading />}
            <section className="space-y-1">
              <h3 className="font-semibold">Your question</h3>
              <p className="break-words whitespace-pre-wrap">{question}</p>
            </section>
            <section className="space-y-1">
              <h3 className="font-semibold">Records the answer cites</h3>
              {sources.length ? (
                <>
                  <ul className="list-disc pl-5">
                    {sources.map((source) => <li key={source.ref}>{source.label}</li>)}
                  </ul>
                  <p className="text-text-muted">Used to answer the question above.</p>
                </>
              ) : (
                <p className="text-text-muted">The answer cites none.</p>
              )}
            </section>
            <section className="space-y-1">
              <h3 className="font-semibold">Never sent</h3>
              <p className="text-text-muted">{NEVER_SENT}</p>
            </section>
            {state.messages && (
              <details className="border-t border-border pt-2">
                <summary className="min-h-11 cursor-pointer py-2 font-medium text-accent">
                  Technical details: everything that was sent
                </summary>
                <div className="space-y-3">
                  {state.messages.map((m, index) => (
                    <div key={index}>
                      <p className="text-xs font-semibold text-text-muted uppercase">{String(m.role)}</p>
                      <pre className="rounded-lg bg-surface-muted p-3 text-xs break-words whitespace-pre-wrap">
                        {m.content ? String(m.content) : JSON.stringify(m.tool_calls, null, 2)}
                      </pre>
                    </div>
                  ))}
                </div>
              </details>
            )}
          </div>
        </div>
      )}
    </Modal>
  )
}

function Bubble({ message, seeSent }: { message: Message; seeSent: (id: string) => void }) {
  if (message.role === 'user') {
    return (
      <li className={ASKED}>
        {message.content}
      </li>
    )
  }
  const sources = message.sources ?? []
  return (
    <li className="max-w-full space-y-2">
      <div className={ANSWERED}>
        <Answer text={message.content} sources={sources} />
        {sources.length > 0 && (
          <p className="text-xs text-text-muted">
            Sources:{' '}
            {sources.map((s, index) => `${index + 1}. ${s.label}`).join(' · ')}
          </p>
        )}
      </div>
      <p className="flex flex-wrap items-center gap-x-3 text-xs text-text-muted">
        <span>
          {message.kind === 'instant' || message.kind === 'facts' ? 'From your records, no AI' : 'AI answer, check important details'}
        </span>
        {message.was_sent && (
          <button type="button" onClick={() => seeSent(message.id)} className="min-h-9 font-medium text-accent">
            What the AI saw
          </button>
        )}
      </p>
      {message.proposals?.map((p) => <ProposalCard key={p.id} card={p} />)}
    </li>
  )
}

interface Pending {
  question: string
  text: string
  sources?: Source[]
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms))

export function CopilotPage() {
  const [params, setParams] = useSearchParams()
  const chatId = params.get('chat')
  const programmeId = params.get('programme')
  const screen = params.get('screen') as 'finance' | 'visa' | null
  const { preferences } = useAccount()
  const wide = useWide()
  const queries = useQueryClient()
  const status = useCopilotStatus()
  const chat = useConversation(chatId)
  const programmes = useProgrammes()
  const [draft, setDraft] = useState('')
  const [pending, setPending] = useState<Pending | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<Error | null>(null)
  const [note, setNote] = useState('')
  // The last question put to the AI, to send again after a failure.
  const [asked, setAsked] = useState('')
  const [sent, setSent] = useState<string | null>(null)
  const [drawer, setDrawer] = useState(false)
  const [more, setMore] = useState(false)
  const [quick, setQuick] = useState(false)
  const abort = useRef<AbortController | null>(null)
  const end = useRef<HTMLDivElement>(null)
  // How much of the answer has arrived, and how much of it is on screen.
  const total = useRef(0)
  const typed = useRef(0)
  const panel = useSidebar(CHATS)

  const onShow = useCallback((shown: number) => {
    typed.current = shown
    // Follow the answer as it grows, unless the reader has scrolled away.
    const mark = end.current
    if (mark && mark.getBoundingClientRect().top < window.innerHeight + 100) mark.scrollIntoView?.({ block: 'nearest' })
  }, [])

  /** Waits for the typing to finish, so the saved answer does not jump in ahead of it. */
  async function caughtUp(signal: AbortSignal) {
    while (typed.current < total.current && !signal.aborted) await pause(50)
  }

  const about = programmes.data?.programmes.find((p) => p.id === programmeId)
  const aboutLabel = about ? `${about.university.name} · ${about.name}` : screen === 'finance' ? 'Finance' : screen === 'visa' ? 'Visa and relocation' : null
  const ai = status.data
  const ready = !!ai?.allowed && ai.consented && ai.configured
  const messages = (chatId && chat.data?.messages) || []

  const keepContext = () => {
    const next = new URLSearchParams()
    if (programmeId) next.set('programme', programmeId)
    if (screen) next.set('screen', screen)
    return next
  }
  const open = (id: string | null) => {
    const next = keepContext()
    if (id) next.set('chat', id)
    setParams(next, { replace: true })
    setProblem(null)
    setAsked('')
    setNote('')
    setDrawer(false)
    setMore(false)
    setQuick(false)
  }

  // A chat belongs to one country.
  const country = preferences.country
  const shown = useRef(country)
  useEffect(() => {
    if (shown.current === country) return
    shown.current = country
    setParams({}, { replace: true })
    void queries.invalidateQueries({ queryKey: ['copilot'] })
  }, [country, queries, setParams])

  useEffect(() => {
    // In braces: newer browsers return a promise here, which React would take for a clean-up.
    end.current?.scrollIntoView?.({ block: 'nearest' })
  }, [messages.length, pending?.text])
  useEffect(() => () => abort.current?.abort(), [])

  async function reload(id: string) {
    await queries.fetchQuery({
      queryKey: ['copilot', 'chat', id],
      queryFn: () => call(api.GET('/api/copilot/conversations/{conversation_id}', { params: { path: { conversation_id: id } } })),
      staleTime: 0,
    })
    void queries.invalidateQueries({ queryKey: ['copilot', 'chats'] })
    void queries.invalidateQueries({ queryKey: ['copilot', 'status'] })
  }

  async function run(path: '/api/copilot/messages' | '/api/copilot/summary', question: string, body: Record<string, unknown>) {
    const controller = new AbortController()
    abort.current = controller
    let id = chatId
    setBusy(true)
    setProblem(null)
    setNote('')
    setPending({ question, text: '' })
    total.current = 0
    typed.current = 0
    try {
      await stream(
        path,
        { ...body, conversation_id: chatId, timezone: timezone() },
        (event) => {
          if (event.type === 'start') {
            id = event.conversation_id
            setDraft('')
          } else if (event.type === 'delta') {
            total.current += event.text.length
            setPending((p) => p && { ...p, text: p.text + event.text })
          } else if (event.type === 'reset') {
            total.current = 0
            typed.current = 0
            setPending((p) => p && { ...p, text: '' })
          } else if (event.type === 'error') setProblem(new ApiError(502, event.code, event.message))
          else {
            const { content, sources } = event.message
            total.current = content.length
            setPending((p) => p && { ...p, text: content, sources })
            if (event.note) setNote(`${event.note} Here are the facts without the AI.`)
          }
        },
        controller.signal,
      )
    } catch (error) {
      if (!controller.signal.aborted) setProblem(error as Error)
    }
    await caughtUp(controller.signal)
    try {
      if (id) {
        // After Stop the server needs a moment to keep what had arrived.
        if (controller.signal.aborted) await new Promise((r) => setTimeout(r, 500))
        await reload(id)
        const next = keepContext()
        next.set('chat', id)
        setParams(next, { replace: true })
      }
    } finally {
      setPending(null)
      setBusy(false)
    }
  }

  const ask = (text: string) => {
    setAsked(text)
    void run('/api/copilot/messages', text, {
      text,
      page: programmeId || screen ? { programme_id: about?.id ?? null, screen } : null,
    })
  }

  async function instant(kind: InstantKind) {
    const controller = new AbortController()
    abort.current = controller
    const question = INSTANT.find((i) => i.kind === kind)!.label
    setBusy(true)
    setProblem(null)
    setAsked('')
    setNote('')
    setPending({ question, text: '' })
    total.current = 0
    typed.current = 0
    try {
      const data = await call(api.POST('/api/copilot/instant', { body: { kind, conversation_id: chatId, timezone: timezone() } }))
      const answer = data.messages.at(-1)!
      total.current = answer.content.length
      setPending({ question, text: answer.content, sources: answer.sources })
      await caughtUp(controller.signal)
      queries.setQueryData(['copilot', 'chat', data.id], data)
      void queries.invalidateQueries({ queryKey: ['copilot', 'chats'] })
      const next = keepContext()
      next.set('chat', data.id)
      setParams(next, { replace: true })
    } catch (error) {
      setProblem(error as Error)
    } finally {
      setPending(null)
      setBusy(false)
    }
  }

  function submit(event?: FormEvent) {
    event?.preventDefault()
    if (draft.trim() && ready && !busy) ask(draft.trim())
  }

  if (status.error) return <ErrorState error={status.error} onRetry={() => void status.refetch()} />
  if (!ai) return <Loading />

  const side = (
    <>
      <ChatList active={chatId} open={open} />
      <SharingPanel status={ai} />
    </>
  )
  const off = !ai.configured
    ? 'AI answers are not set up on this server yet. Instant answers and the weekly summary work without them.'
    : !ai.allowed
      ? 'AI answers are not switched on for this account. Instant answers and the weekly summary work without them.'
      : null
  const started = !!messages.length || !!pending
  // The answer being explained, and the question before it.
  const explained = messages.findIndex((m) => m.id === sent)
  const shared = SWITCHES.filter((s) => ai.switches[s.key]).map((s) => s.label.toLowerCase())

  return (
    <div className={`space-y-5 text-[13px] ${COMPACT}`}>
      <PageHead
        eyebrow={`Ask about your ${countryName(country)} applications.`}
        title="AI Copilot"
        note="Answers come from your records. It suggests; you decide."
      >
        {!wide && <button type="button" onClick={() => setDrawer(true)} className={headButton('outline')}>Chats</button>}
        <button type="button" onClick={() => open(null)} className={headButton('outline')}>
          <Plus aria-hidden className="size-4" />New chat
        </button>
      </PageHead>

      <div className="grid items-start gap-5" style={wide ? { gridTemplateColumns: `${panel.width}px minmax(0,1fr)` } : undefined}>
        {wide && <SidePanel panel={panel}>{side}</SidePanel>}

        <div className="min-w-0 space-y-4">
          {off && <p className="rounded-xl border border-border bg-surface p-3 text-text-muted">{off}</p>}
          {!off && !ai.consented && <Consent status={ai} />}

          <div className="min-w-0 rounded-2xl border border-border bg-surface">
          <section aria-label="Conversation" className="min-w-0 space-y-4 p-4">
            {chat.error && chatId && <ErrorState error={chat.error} onRetry={() => void chat.refetch()} />}
            {chatId && chat.isLoading && <Loading />}
            {!messages.length && !pending && !chat.isLoading && (
              <div className="flex flex-col items-center gap-2 py-8 text-center">
                <MessageSquare aria-hidden className="size-8 text-text-muted" />
                <h2 className="font-serif text-base font-medium">What would you like to know?</h2>
                <p className="max-w-sm text-text-muted">The buttons below answer straight from your records, without the AI.</p>
                {ready && (
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                    {SUGGESTIONS.slice(0, more ? SUGGESTIONS.length : 2).map((q) => (
                      <button key={q} type="button" className={chip} disabled={busy} onClick={() => ask(q)}>{q}</button>
                    ))}
                    <button type="button" aria-expanded={more} onClick={() => setMore(!more)} className="min-h-11 px-2 font-medium text-accent lg:min-h-9">
                      {more ? 'Fewer suggestions' : 'More suggestions'}
                    </button>
                  </div>
                )}
              </div>
            )}
            <ul className="space-y-4">
              {messages.map((m) => <Bubble key={m.id} message={m} seeSent={setSent} />)}
              {pending && (
                <>
                  <li className={ASKED}>{pending.question}</li>
                  <li>
                    <div className={ANSWERED}>
                      {pending.text ? <Typed text={pending.text} sources={pending.sources} onShow={onShow} /> : <Loading label="Answering" />}
                    </div>
                  </li>
                </>
              )}
            </ul>
            <p aria-live="polite" className="sr-only">
              {pending ? '' : messages.at(-1)?.role === 'assistant' ? 'Answer ready' : ''}
            </p>
            {note && <p role="status" className="text-text-muted">{note}</p>}
            {problem instanceof SensitiveError ? (
              <div role="alert" className="space-y-2 rounded-xl border border-border bg-surface-muted p-3">
                <p>{problem.message} Found: {problem.found}.</p>
                <p className="text-xs text-text-muted break-words">{problem.cleaned}</p>
                <Button size="sm" onClick={() => ask(problem.cleaned)}>Send with it removed</Button>
              </div>
            ) : (
              problem && (
                <div className="space-y-2">
                  <Notice tone="danger" persistent>{problem.message}</Notice>
                  {asked && ready && (
                    <Button variant="secondary" size="sm" disabled={busy} onClick={() => ask(asked)}>
                      Try again
                    </Button>
                  )}
                </div>
              )
            )}
            {/* The margin keeps the newest answer clear of the composer below. */}
            <div ref={end} className="scroll-mb-72" />
          </section>

          <div
            // Stays in reach once there is a conversation.
            className={`${started ? 'sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-[5] lg:bottom-3' : ''} space-y-2 rounded-b-2xl border-t border-border bg-surface p-3`}
          >
            {started && (
              <button type="button" aria-expanded={quick} onClick={() => setQuick(!quick)} className="min-h-11 text-[13px] font-medium text-accent lg:min-h-9">
                Quick answers
              </button>
            )}
            {(!started || quick) && (
              <div className="flex gap-2 overflow-x-auto [scrollbar-width:none] lg:flex-wrap">
                {INSTANT.map((i) => (
                  <button key={i.kind} type="button" className={`${chip} shrink-0`} disabled={busy} onClick={() => { setQuick(false); void instant(i.kind) }}>
                    {i.label}
                  </button>
                ))}
                <button type="button" className={`${chip} shrink-0`} disabled={busy} onClick={() => { setQuick(false); setAsked(''); void run('/api/copilot/summary', 'Summarise my week', {}) }}>
                  Summarise my week
                </button>
              </div>
            )}
            {aboutLabel && (
              <p className="text-xs text-text-muted">
                Asking about <span className="font-medium text-text">{aboutLabel}</span>{' '}
                <button type="button" className="text-accent" onClick={() => setParams(chatId ? { chat: chatId } : {}, { replace: true })}>Clear</button>
              </p>
            )}
            <form onSubmit={submit} className="flex items-end gap-2">
              <textarea
                aria-label="Your question"
                rows={wide ? 2 : 1}
                maxLength={2000}
                value={draft}
                disabled={!ready}
                placeholder={ready ? 'Ask about your applications…' : 'AI answers are off'}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) submit(event)
                }}
                className={`${controlClass} resize-none py-2 !text-base lg:!text-[13px]`}
              />
              {busy && pending ? (
                <Button variant="secondary" onClick={() => abort.current?.abort()} aria-label="Stop">
                  <Square aria-hidden className="size-4" />
                </Button>
              ) : (
                <Button type="submit" disabled={!ready || busy || !draft.trim()} aria-label="Send">
                  <Send aria-hidden className="size-4" />
                </Button>
              )}
            </form>
            {ready && (
              <p className="text-xs text-text-muted">
                Sent to Groq{shared.length ? `, including ${shared.join(', ')}` : ''}. Do not type ID numbers or private details.{' '}
                <Link to="/privacy#ai" className="text-accent">What is sent</Link>
              </p>
            )}
          </div>
          </div>
        </div>
      </div>

      {sent && (
        <Sent
          id={sent}
          question={messages[explained - 1]?.content ?? ''}
          sources={messages[explained]?.sources ?? []}
          onClose={() => setSent(null)}
        />
      )}
      {drawer && !wide && (
        <Modal label="Chats and sharing" dirty={false} onClose={() => setDrawer(false)} className="">
          {(close) => (
            <div className="max-h-[85dvh] space-y-4 overflow-y-auto p-4 text-[13px]">
              <button type="button" onClick={close} className={headButton('outline')}>Close</button>
              {side}
            </div>
          )}
        </Modal>
      )}
    </div>
  )
}
