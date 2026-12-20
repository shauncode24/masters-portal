// Paste requirements from the official page; the AI suggests them and you add the ones that are right.
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { TextArea } from '../../../components/form'
import { headButton } from '../../../components/layout'
import { Modal } from '../../../components/Modal'
import { Button, Notice, UrlField } from '../../../components/ui'
import { api, call } from '../../../lib/api'
import { useCopilotStatus } from '../../../lib/copilot'
import { normalizeUrl } from '../../../lib/url'
import { ProposalCard } from '../../copilot/Cards'
import { Block } from './shared'

const MAX = 6000

export function PasteRequirements({ programmeId, officialUrl }: { programmeId: string; officialUrl?: string | null }) {
  const status = useCopilotStatus()
  const queries = useQueryClient()
  const key = ['copilot', 'suggestions', programmeId]
  const path = { programme_id: programmeId }
  const ai = status.data
  const suggestions = useQuery({
    queryKey: key,
    enabled: !!ai?.allowed,
    queryFn: () => call(api.GET('/api/copilot/programmes/{programme_id}/suggestions', { params: { path } })),
  })
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [url, setUrl] = useState(officialUrl ?? '')
  const read = useMutation({
    mutationFn: () =>
      call(api.POST('/api/copilot/programmes/{programme_id}/suggestions', {
        params: { path },
        body: { text, source_url: normalizeUrl(url) || null },
      })),
    onSuccess: (found) => {
      queries.setQueryData(key, found)
      if (found.length) {
        setOpen(false)
        setText('')
      }
    },
  })
  if (!ai) return null
  if (!ai.allowed || !ai.configured) {
    return (
      <Block title="AI suggestions waiting for you">
        <p className="text-xs text-text-muted">The AI assistant is not available for this account. Add requirements by hand above.</p>
      </Block>
    )
  }

  return (
    <Block
      title="AI suggestions waiting for you"
      intro="The AI reads text you copy from the official page. Nothing is saved until you press Add."
      aside={
        ai.consented ? (
          <button type="button" onClick={() => setOpen(true)} className={headButton('outline')}>Paste text</button>
        ) : (
          <Link to="/copilot" className="text-accent">Turn on the AI</Link>
        )
      }
    >
      {suggestions.data?.length ? (
        suggestions.data.map((card) => <ProposalCard key={card.id} card={card} />)
      ) : (
        <p className="text-xs text-text-muted">No suggestions waiting. To get some, use “Paste text” with the requirements from the official page.</p>
      )}
      {open && (
        <Modal label="Paste requirements" dirty={!!text} onClose={() => setOpen(false)} className="">
          {(close) => (
            <form
              className="max-h-[85dvh] space-y-3 overflow-y-auto p-4"
              onSubmit={(event: FormEvent) => {
                event.preventDefault()
                read.mutate()
              }}
            >
              <h2 className="font-serif text-lg font-medium">Paste requirements</h2>
              <TextArea label="Text from the official page" rows={10} value={text} onChange={(e) => setText(e.target.value)} />
              <p className={`text-xs ${text.length > MAX ? 'text-danger' : 'text-text-muted'}`}>
                {text.length.toLocaleString('en-GB')} of {MAX.toLocaleString('en-GB')} characters. This text is sent to Groq.
              </p>
              <UrlField label="Page address" value={url} onChange={(e) => setUrl(e.target.value)} />
              <div className="flex gap-2">
                <Button type="submit" busy={read.isPending} disabled={text.trim().length < 20 || text.length > MAX}>Read</Button>
                <Button variant="secondary" onClick={close}>Cancel</Button>
              </div>
              {read.error && <Notice tone="danger">{read.error.message}</Notice>}
              {read.data && !read.data.length && (
                <p role="status" className="text-compact text-text-muted">No requirement could be matched to that text.</p>
              )}
            </form>
          )}
        </Modal>
      )}
    </Block>
  )
}
