// The files attached to one part of the profile.
import { Camera, Download, Eye, FileText, LoaderCircle, RefreshCw, Upload } from 'lucide-react'
import { useRef, useState, type ChangeEvent } from 'react'
import { api, call } from '../../lib/api'
import { asInput, uploadDocument, useProfileChange, type Doc, type Profile } from '../../lib/profile'
import { RemoveButton } from '../form'
import { Button, controlClass, Notice } from '../ui'
import { useViewer } from './viewerContext'

const ACCEPT = 'application/pdf,image/*,.heic,.heif'
const action = 'inline-flex min-h-11 items-center gap-1 px-2 text-sm font-medium text-accent'
const path = (id: string) => ({ params: { path: { document_id: id } } })

async function download(id: string) {
  const { url } = await call(api.GET('/api/documents/{document_id}/link', path(id)))
  const link = document.createElement('a')
  link.href = url
  link.click()
}

/** A button that opens the file picker, or the camera. */
function Pick({
  label,
  icon: Icon,
  camera,
  busy,
  onPick,
  plain,
}: {
  label: string
  icon: typeof Upload
  camera?: boolean
  busy?: boolean
  plain?: boolean
  onPick: (file: File) => void
}) {
  const input = useRef<HTMLInputElement>(null)

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    // Cleared so that picking the same file again still counts.
    event.target.value = ''
    if (file) onPick(file)
  }

  return (
    <>
      <input
        ref={input}
        type="file"
        hidden
        data-testid={camera ? 'camera-input' : 'file-input'}
        accept={camera ? 'image/*' : ACCEPT}
        capture={camera ? 'environment' : undefined}
        onChange={choose}
      />
      {plain ? (
        <button type="button" className={action} onClick={() => input.current?.click()}>
          <Icon aria-hidden className="size-4" />
          {label}
        </button>
      ) : (
        <Button variant="secondary" busy={busy} onClick={() => input.current?.click()}>
          <Icon aria-hidden className="size-4" />
          {label}
        </Button>
      )}
    </>
  )
}

function Reading({ doc }: { doc: Doc }) {
  if (doc.extraction === 'queued') {
    return (
      <p role="status" className="flex items-center gap-2 text-sm text-text-muted">
        <LoaderCircle aria-hidden className="size-4 animate-spin" />
        Reading the document. This can take a minute.
      </p>
    )
  }
  if (doc.extraction_note) {
    return <p className="text-sm text-text-muted">{doc.extraction_note}</p>
  }
  if (doc.extraction === 'no_template') {
    return (
      <p className="text-sm text-text-muted">
        Not read automatically. Tap View to keep it beside the form while you type.
      </p>
    )
  }
  return null
}

function Entry({ doc, older, rename }: { doc: Doc; older: Doc[]; rename?: boolean }) {
  const open = useViewer()
  const [title, setTitle] = useState(doc.title)
  const replace = useProfileChange((file: File) => uploadDocument(file, doc.slot, doc.id))
  const remove = useProfileChange((id: string) =>
    call(api.DELETE('/api/documents/{document_id}', path(id))),
  )
  const retry = useProfileChange(() =>
    call(api.POST('/api/documents/{document_id}/extract', path(doc.id))),
  )
  const retitle = useProfileChange(() =>
    call(api.PATCH('/api/documents/{document_id}', { ...path(doc.id), body: asInput({ title }) })),
  )
  const error = replace.error ?? remove.error ?? retry.error ?? retitle.error

  const confirmRemove = (target: Doc) =>
    window.confirm(`Delete the file "${target.filename}"? This cannot be undone.`) &&
    remove.mutate(target.id)

  return (
    <li className="space-y-1 rounded-lg border border-border p-3">
      <div className="flex items-center gap-2">
        <FileText aria-hidden className="size-5 shrink-0 text-text-muted" />
        {rename ? (
          <input
            aria-label={`Title of ${doc.filename}`}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            onBlur={() => title.trim() && title !== doc.title && retitle.mutate()}
            className={`${controlClass} min-w-0 flex-1`}
          />
        ) : (
          <span className="min-w-0 flex-1 truncate text-sm font-medium">{doc.filename}</span>
        )}
        <RemoveButton label={`Delete ${doc.filename}`} onClick={() => confirmRemove(doc)} />
      </div>
      <Reading doc={doc} />
      <div className="flex flex-wrap">
        <button type="button" className={action} onClick={() => open({ documentId: doc.id, page: 1 })}>
          <Eye aria-hidden className="size-4" />
          View
        </button>
        <button type="button" className={action} onClick={() => void download(doc.id)}>
          <Download aria-hidden className="size-4" />
          Download
        </button>
        <Pick plain label="Replace" icon={Upload} onPick={(file) => replace.mutate(file)} />
        {(doc.extraction === 'failed' || doc.extraction === 'done') && (
          <button type="button" className={action} onClick={() => retry.mutate()}>
            <RefreshCw aria-hidden className="size-4" />
            Read again
          </button>
        )}
      </div>
      {replace.isPending && <p role="status" className="text-sm text-text-muted">Uploading…</p>}
      {older.length > 0 && (
        <details className="text-sm">
          <summary className="min-h-11 cursor-pointer py-2 text-text-muted">
            Older versions ({older.length})
          </summary>
          <ul>
            {older.map((previous) => (
              <li key={previous.id} className="flex items-center gap-2">
                <button
                  type="button"
                  className={`${action} min-w-0 flex-1`}
                  onClick={() => open({ documentId: previous.id, page: 1 })}
                >
                  <span className="truncate">{previous.filename}</span>
                </button>
                <RemoveButton
                  label={`Delete old ${previous.filename}`}
                  onClick={() => confirmRemove(previous)}
                />
              </li>
            ))}
          </ul>
        </details>
      )}
      {error && <Notice tone="danger">{error.message}</Notice>}
    </li>
  )
}

export function Documents({
  profile,
  slot,
  title,
  rename,
}: {
  profile: Profile
  slot: string
  title: string
  rename?: boolean
}) {
  const add = useProfileChange((file: File) => uploadDocument(file, slot))
  const all = profile.documents.filter((d) => d.slot === slot)
  const current = all.filter((d) => !d.superseded)
  const older = all.filter((d) => d.superseded)

  return (
    <div className="space-y-2" role="group" aria-label={title}>
      <p className="text-sm font-medium">{title}</p>
      {current.length > 0 && (
        <ul className="space-y-2">
          {current.map((doc, index) => (
            <Entry key={doc.id} doc={doc} rename={rename} older={index === 0 ? older : []} />
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        <Pick camera label="Take photo" icon={Camera} busy={add.isPending} onPick={(f) => add.mutate(f)} />
        <Pick label="Choose file" icon={Upload} busy={add.isPending} onPick={(f) => add.mutate(f)} />
      </div>
      {!current.length && (
        <p className="text-xs text-text-muted">Optional. PDF or photo.</p>
      )}
      {add.error && <Notice tone="danger">{add.error.message}</Notice>}
    </div>
  )
}
