// Shortlisting in a hurry: the four things worth noting while reading a programme page.
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { Modal } from '../../components/Modal'
import { Button, Field, Notice, UrlField } from '../../components/ui'
import { api, call } from '../../lib/api'
import { useAccount } from '../../lib/me'
import { useProgrammeChange, type ProgrammeIn } from '../../lib/planner'
import { asInput } from '../../lib/profile'

const EMPTY = { university_name: '', name: '', official_url: '', deadline: '' }

export function QuickAdd({ onClose }: { onClose: () => void }) {
  const { preferences } = useAccount()
  const country = preferences.country
  const intake = preferences.intake?.[country]
  const navigate = useNavigate()
  const [draft, setDraft] = useState(EMPTY)
  const dirty = JSON.stringify(draft) !== JSON.stringify(EMPTY)
  const save = useProgrammeChange((body: ProgrammeIn) => call(api.POST('/api/programmes', { body })))
  const field = (key: keyof typeof EMPTY) => ({
    value: draft[key],
    onChange: (event: { target: { value: string } }) => setDraft((d) => ({ ...d, [key]: event.target.value })),
  })

  function submit(event: FormEvent) {
    event.preventDefault()
    const body = {
      ...draft,
      country,
      route: country === 'de' ? 'uni_assist' : 'direct',
      intake_term: intake?.term,
      intake_year: intake?.year,
    }
    save.mutate(asInput(body as never) as ProgrammeIn, {
      onSuccess: (saved) => {
        onClose()
        void navigate(`/universities/${saved.id}`)
      },
    })
  }

  return (
    <Modal label="Quick add" dirty={dirty} onClose={onClose} className="!max-w-md">
      {(close) => (
        <form onSubmit={submit} className="space-y-4 p-5">
          <div>
            <h2 className="font-serif text-lg font-medium">Quick add</h2>
            <p className="text-xs text-text-muted">The rest can be filled in later with Edit.</p>
          </div>
          <Field label="University" required autoFocus {...field('university_name')} />
          <Field label="Programme name" required {...field('name')} />
          <UrlField label="Official programme page" {...field('official_url')} />
          <Field label="Application deadline" type="date" {...field('deadline')} />
          {save.error && <Notice tone="danger">{save.error.message}</Notice>}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={close}>Cancel</Button>
            <Button type="submit" busy={save.isPending}>Add programme</Button>
          </div>
        </form>
      )}
    </Modal>
  )
}
