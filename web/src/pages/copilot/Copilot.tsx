// The Copilot: instant answers from the records, and AI answers when it is switched on.
import { useQueryClient } from '@tanstack/react-query'
import { ArrowUp, ChevronDown, Lock, Plus, Sparkles, Square, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { COMPACT, headButton, PageHead } from '../../components/layout'
import { Modal } from '../../components/Modal'
import { Button, ErrorState, Loading, Notice } from '../../components/ui'
import { api, ApiError, call } from '../../lib/api'
import {
  SensitiveError, stream, SWITCHES, timezone, useConversation, useConversations, useCopilotSettings, useCopilotStatus,
  NEVER_SENT, type CopilotStatus, type InstantKind, type Message, type Source,
} from '../../lib/copilot'
import { termName } from '../../lib/countries'
import { useAccount } from '../../lib/me'
import { useProgrammes } from '../../lib/planner'
import { useWide } from '../../lib/useWide'
import { Answer } from './Answer'
import { ProposalCard } from './Cards'
import { Consent } from './Sharing'
import { Typed } from './Typed'

const INSTANT: { kind: InstantKind; label: string }[] = [
  { kind: 'due', label: 'Due this month' },
  { kind: 'missing', label: 'Missing for my applications' },
  { kind: 'budget', label: 'Spend against budget' },
  { kind: 'visa', label: 'Visa steps left' },
]
/** What the AI can be asked in an empty chat. */
const SUGGESTIONS = ['What should I do first?', 'Do I meet the requirements?']

const chip =
  'inline-flex min-h-11 items-center rounded-full border border-border-strong bg-surface px-3 text-[13px] font-medium hover:bg-surface-muted disabled:opacity-50 lg:min-h-9'
const ASKED = 'ml-auto w-fit max-w-[85%] rounded-xl border border-border bg-surface px-3 py-2.5 break-words whitespace-pre-wrap'
const HEADING = 'flex items-baseline justify-between gap-2 border-b border-border pb-2 font-serif text-base font-medium'
// A 4px bar. Chrome and Safari take the -webkit- rules; Firefox only has "thin".
const THIN =
  '[&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-border-strong supports-[-moz-appearance:none]:[scrollbar-color:var(--border-strong)_transparent] supports-[-moz-appearance:none]:[scrollbar-width:thin]'
/** Below this many AI requests left today, the page says so. */
const FEW = 10

/** "Today, 09:42", "Yesterday" or "14 Dec". */
function when(iso: string) {
  const date = new Date(iso)
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(iso).setHours(0, 0, 0, 0)) / 86_400_000)
  if (days === 0) return `Today, ${date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`
  if (days === 1) return 'Yesterday'
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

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
    <section aria-label="Chat history" className="flex min-h-0 flex-col">
      <h2 className={HEADING}>
        Chat history
        {!!chats.data?.length && <span className="font-sans text-xs font-normal text-text-muted">{chats.data.length}</span>}
      </h2>
      {!chats.data?.length && <p className="py-3 text-xs text-text-muted">No chats yet.</p>}
      <ul className={`max-h-64 min-h-24 overflow-y-auto pr-1 ${THIN}`}>
        {chats.data?.map((c) => (
          <li key={c.id} className="group flex items-center gap-1 border-b border-border last:border-b-0">
            <button
              type="button"
              aria-current={c.id === active ? 'true' : undefined}
              onClick={() => open(c.id)}
              className="min-h-11 min-w-0 flex-1 py-2 text-left"
            >
              <span className={`block truncate text-[13px] ${c.id === active ? 'font-medium text-accent' : ''}`}>{c.title}</span>
              <span className="block text-xs text-text-muted">{when(c.updated_at)}</span>
            </button>
            <button
              type="button"
              aria-label={`Delete ${c.title}`}
              onClick={() => void remove(c.id, c.title)}
              // Always there on a touch screen; on a desktop it shows when the row is pointed at or focused.
              className="flex size-9 shrink-0 items-center justify-center rounded-md text-text-muted hover:text-danger lg:opacity-0 lg:group-focus-within:opacity-100 lg:group-hover:opacity-100"
            >
              <Trash2 aria-hidden className="size-3.5" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** The switches for what else may be shared, and where the rest of the privacy terms are. */
function SharingPanel({ status }: { status: CopilotStatus }) {
  const save = useCopilotSettings()
  if (!status.allowed || !status.consented) return null
  return (
    <section aria-label="Shared with Copilot" className="shrink-0 space-y-3">
      <div>
        <h2 className={HEADING}>Shared with Copilot</h2>
        {SWITCHES.map((item) => {
          const on = status.switches[item.key] ?? false
          return (
            <button
              key={item.key}
              type="button"
              role="switch"
              aria-checked={on}
              onClick={() => save.mutate({ [item.key]: !on })}
              className="flex min-h-11 w-full items-center gap-3 border-b border-border py-1.5 text-left last:border-b-0"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-[13px]">{item.label}</span>
                <span className="block text-xs text-text-muted">{item.note}</span>
              </span>
              <span aria-hidden className={`flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${on ? 'bg-accent' : 'bg-border-strong'}`}>
                <span className={`size-4 rounded-full bg-surface transition-transform ${on ? 'translate-x-4' : ''}`} />
              </span>
            </button>
          )
        })}
        {save.error && <Notice tone="danger">{save.error.message}</Notice>}
      </div>
      {status.remaining <= FEW && (
        <p className="text-xs text-warning">{status.remaining} of {status.daily_limit} AI requests left today.</p>
      )}
      <p className="flex gap-2 text-xs text-text-muted">
        <Lock aria-hidden className="mt-0.5 size-3.5 shrink-0" />
        <span>
          Your programmes, deadlines and checklist are always shared with the AI (Groq); these switches add more. Do not
          type ID numbers. <Link to="/privacy#ai" className="text-accent">Privacy details →</Link>
        </span>
      </p>
    </section>
  )
}

/** "What the AI saw": in plain words first, then the exact text that left the server. */
function Sent({ id, question, sources }: { id: string; question: string; sources: Source[] }) {
  const [state, setState] = useState<{ messages?: Record<string, unknown>[]; error?: string }>({})
  useEffect(() => {
    call(api.GET('/api/copilot/messages/{message_id}/sent', { params: { path: { message_id: id } } }))
      .then((data) => setState({ messages: data.messages as Record<string, unknown>[] }))
      .catch((error: Error) => setState({ error: error.message }))
  }, [id])
  return (
    <div className="space-y-3 rounded-xl border border-border bg-surface p-3">
      {state.error && <Notice tone="danger">{state.error}</Notice>}
      {!state.messages && !state.error && <Loading />}
      <section className="space-y-1">
        <h3 className="font-semibold">Your question</h3>
        <p className="break-words whitespace-pre-wrap">{question}</p>
      </section>
      <section className="space-y-1">
        <h3 className="font-semibold">Records the answer cites</h3>
        {sources.length ? (
          <ul className="list-disc pl-5">
            {sources.map((source) => <li key={source.ref}>{source.label}</li>)}
          </ul>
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
  )
}

/** Who wrote an answer: the AI, or the app from the records. */
function Writer({ ai }: { ai: boolean }) {
  return (
    <p className="flex w-fit items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 py-1 text-xs font-medium">
      {ai && <Sparkles aria-hidden className="size-3 text-warning" />}
      {ai ? 'Written by AI · check before relying on it' : 'From your records · no AI'}
    </p>
  )
}

function Bubble({ message, question }: { message: Message; question: string }) {
  const [seen, setSeen] = useState(false)
  if (message.role === 'user') return <li className={ASKED}>{message.content}</li>
  const sources = message.sources ?? []
  return (
    <li className="@container max-w-full space-y-3">
      <Writer ai={message.kind !== 'instant' && message.kind !== 'facts'} />
      <div className="text-[13px] leading-relaxed">
        <Answer text={message.content} sources={sources} />
      </div>
      {sources.length > 0 && (
        <p className="flex flex-wrap items-center gap-x-4 text-xs">
          <span className="text-text-muted">Records used</span>
          {sources.map((source, index) =>
            source.to.startsWith('/') ? (
              <Link key={source.ref} to={source.to} className="inline-flex min-h-9 items-center text-accent">
                {index + 1}. {source.label} →
              </Link>
            ) : (
              <span key={source.ref}>{index + 1}. {source.label}</span>
            ),
          )}
        </p>
      )}
      {!!message.proposals?.length && (
        <div className="grid items-start gap-3 @xl:grid-cols-2">
          {message.proposals.map((p) => <ProposalCard key={p.id} card={p} />)}
        </div>
      )}
      {message.was_sent && (
        <div className="space-y-2 border-t border-border pt-1">
          <button type="button" aria-expanded={seen} onClick={() => setSeen(!seen)} className="flex min-h-9 items-center gap-1 text-xs text-text-muted hover:text-text">
            What the AI saw
            <ChevronDown aria-hidden className={`size-3.5 ${seen ? 'rotate-180' : ''}`} />
          </button>
          {seen && <Sent id={message.id} question={question} sources={sources} />}
        </div>
      )}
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
  const [drawer, setDrawer] = useState(false)
  const abort = useRef<AbortController | null>(null)
  const end = useRef<HTMLDivElement>(null)
  // How much of the answer has arrived, and how much of it is on screen.
  const total = useRef(0)
  const typed = useRef(0)

  const onShow = useCallback((shown: number) => {
    typed.current = shown
    // Follow the answer as it grows, unless the reader has scrolled away.
    const mark = end.current
    const box = mark?.parentElement
    if (mark && box && mark.getBoundingClientRect().top < box.getBoundingClientRect().bottom + 100) mark.scrollIntoView?.({ block: 'nearest' })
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
  const intake = preferences.intake?.[country]
  // Answers from the records, without the AI: offered in an empty chat, and always when the AI is off.
  const starters = (
    <div className="flex flex-wrap gap-2">
      {ready && SUGGESTIONS.map((q) => (
        <button key={q} type="button" className={chip} disabled={busy} onClick={() => ask(q)}>{q}</button>
      ))}
      {INSTANT.map((i) => (
        <button key={i.kind} type="button" className={chip} disabled={busy} onClick={() => void instant(i.kind)}>
          {i.label}
        </button>
      ))}
      <button type="button" className={chip} disabled={busy} onClick={() => { setAsked(''); void run('/api/copilot/summary', 'Summarise my week', {}) }}>
        Summarise my week
      </button>
    </div>
  )

  return (
    <div className={`flex min-h-0 flex-1 flex-col gap-4 text-[13px] ${COMPACT}`}>
      <PageHead
        eyebrow={wide ? (intake ? `Copilot · ${termName(intake.term)} ${intake.year} intake` : 'Copilot') : undefined}
        title="Ask about your applications"
        note={wide ? 'Answers use your programmes, deadlines and checklist. Nothing changes until you approve it.' : undefined}
      >
        {!wide && <button type="button" onClick={() => setDrawer(true)} className={headButton('outline')}>Chats</button>}
        <button type="button" onClick={() => open(null)} className={headButton('primary')}>
          <Plus aria-hidden className="size-4" />New chat
        </button>
      </PageHead>

      <div className="grid min-h-56 flex-1 grid-rows-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_15rem]">
        <div className="flex min-h-0 min-w-0 flex-col gap-3">
          <section aria-label="Conversation" className={`relative min-h-0 min-w-0 flex-1 space-y-4 overflow-y-auto pr-2 ${THIN}`}>
            {off && <p className="rounded-xl border border-border bg-surface p-3 text-text-muted">{off}</p>}
            {!off && !ai.consented && <Consent status={ai} />}
            {chat.error && chatId && <ErrorState error={chat.error} onRetry={() => void chat.refetch()} />}
            {chatId && chat.isLoading && <Loading />}
            {!started && !chat.isLoading && (
              <div className="space-y-3 py-4">
                <h2 className="font-serif text-base font-medium">What would you like to know?</h2>
                {starters}
              </div>
            )}
            <ul className="space-y-5">
              {messages.map((m, index) => <Bubble key={m.id} message={m} question={messages[index - 1]?.content ?? ''} />)}
              {pending && (
                <>
                  <li className={ASKED}>{pending.question}</li>
                  <li className="text-[13px] leading-relaxed">
                    {pending.text ? <Typed text={pending.text} sources={pending.sources} onShow={onShow} /> : <Loading label="Answering" />}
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
            {started && !ready && starters}
            <div ref={end} />
          </section>

          <div className="shrink-0 space-y-2">
            {aboutLabel && (
              <p className="text-xs text-text-muted">
                Asking about <span className="font-medium text-text">{aboutLabel}</span>{' '}
                <button type="button" className="text-accent" onClick={() => setParams(chatId ? { chat: chatId } : {}, { replace: true })}>Clear</button>
              </p>
            )}
            <form onSubmit={submit} className="flex items-center gap-2 rounded-xl border border-border-strong bg-surface p-2 focus-within:border-accent">
              <textarea
                aria-label="Your question"
                rows={1}
                maxLength={2000}
                value={draft}
                disabled={!ready}
                placeholder={!ready ? 'AI answers are off' : wide ? 'Ask about a deadline, document or programme' : 'Ask about your applications'}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) submit(event)
                }}
                className="field-sizing-content max-h-40 min-h-11 min-w-0 flex-1 resize-none bg-transparent px-2 py-2.5 text-base leading-6 outline-none lg:min-h-9 lg:py-2 lg:!leading-5 lg:text-[13px]"
              />
              {busy && pending ? (
                <Button variant="secondary" onClick={() => abort.current?.abort()} aria-label="Stop">
                  <Square aria-hidden className="size-4" />
                </Button>
              ) : (
                <Button type="submit" disabled={!ready || busy || !draft.trim()} aria-label="Send">
                  <ArrowUp aria-hidden className="size-4" />
                </Button>
              )}
            </form>
            {ready && !wide && (
              <p className="text-xs text-text-muted">
                Sent to Groq. Do not type ID numbers or private details. <Link to="/privacy#ai" className="text-accent">What is sent</Link>
              </p>
            )}
          </div>
        </div>

        {wide && <aside className={`flex min-h-0 min-w-0 flex-col gap-5 overflow-y-auto ${THIN}`}>{side}</aside>}
      </div>

      {drawer && !wide && (
        <Modal label="Chats and sharing" dirty={false} onClose={() => setDrawer(false)} className="">
          {(close) => (
            <div className="max-h-[85dvh] space-y-5 overflow-y-auto p-4 text-[13px]">
              <button type="button" onClick={close} className={headButton('outline')}>Close</button>
              {side}
            </div>
          )}
        </Modal>
      )}
    </div>
  )
}
