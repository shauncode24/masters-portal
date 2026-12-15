// The files attached to one part of the profile.
import {
  Camera,
  Download,
  Eye,
  FileText,
  LoaderCircle,
  RefreshCw,
  ScanText,
  Upload,
} from 'lucide-react'
import { useRef, useState, type ChangeEvent, type DragEvent } from 'react'
import { api, call } from '../../lib/api'
import {
  asInput,
  uploadDocument,
  useProfileChange,
  type Doc,
  type Profile,
} from '../../lib/profile'
import { RemoveButton } from '../form'
import { Pill } from '../layout'
import { Panel } from '../rows'
import { Button, controlClass, Notice } from '../ui'
import { useViewer } from './viewerContext'

const ACCEPT = 'application/pdf,image/*,.heic,.heif'
const action = 'inline-flex min-h-9 items-center gap-1 px-2 text-[13px] font-medium text-accent'
const path = (id: string) => ({ params: { path: { document_id: id } } })

export async function download(id: string) {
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
        <Button
          variant="secondary"
          busy={busy}
          className="min-h-9! px-3 text-[13px]"
          onClick={() => input.current?.click()}
        >
          <Icon aria-hidden className="size-4" />
          {label}
        </Button>
      )}
    </>
  )
}

function Reading({ doc, compact }: { doc: Doc; compact?: boolean }) {
  if (doc.extraction === 'queued') {
    return (
      <p role="status" className="flex items-center gap-2 text-sm text-text-muted">
        <LoaderCircle aria-hidden className="size-4 animate-spin" />
        {doc.slot === 'syllabus'
          ? 'Splitting the syllabus into sections.'
          : 'Reading the document. This can take a minute.'}
      </p>
    )
  }
  if (doc.extraction_note) {
    // "Filled 41 of 41 values" is noise once the row is slim; problems still show.
    if (compact && doc.extraction_note.startsWith('Filled')) return null
    return <p className="text-sm text-text-muted">{doc.extraction_note}</p>
  }
  if (doc.extraction === 'no_template') {
    return (
      <p className="text-sm text-text-muted">
        This kind of document is not read automatically yet. Open it beside the form and type the
        values, or box an area in the viewer to read just that.
      </p>
    )
  }
  return null
}

function Entry({
  doc,
  older,
  rename,
  compact,
}: {
  doc: Doc
  older: Doc[]
  rename?: boolean
  compact?: boolean
}) {
  const open = useViewer()
  const [title, setTitle] = useState(doc.title)
  const replace = useProfileChange((file: File) => uploadDocument(file, doc.slot, doc.id))
  const remove = useProfileChange((id: string) =>
    call(api.DELETE('/api/documents/{document_id}', path(id))),
  )
  const retry = useProfileChange(async () => {
    // A syllabus is split into sections rather than read into fields.
    if (doc.slot === 'syllabus') {
      await call(api.POST('/api/syllabus/documents/{document_id}/split', path(doc.id)))
      return call(api.GET('/api/profile'))
    }
    return call(api.POST('/api/documents/{document_id}/extract', path(doc.id)))
  })
  const retitle = useProfileChange(() =>
    call(
      api.PATCH('/api/documents/{document_id}', {
        ...path(doc.id),
        body: asInput({ title }),
      }),
    ),
  )
  const error = replace.error ?? remove.error ?? retry.error ?? retitle.error

  const confirmRemove = (target: Doc) =>
    window.confirm(`Delete the file "${target.filename}"? This cannot be undone.`) &&
    remove.mutate(target.id)

  return (
    <li className={compact ? 'space-y-1' : 'space-y-1 border-b border-border pb-1.5'}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
        <FileText aria-hidden className="size-4 shrink-0 text-text-muted" />
        {rename ? (
          <input
            aria-label={`Title of ${doc.filename}`}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            onBlur={() => title.trim() && title !== doc.title && retitle.mutate()}
            className={`${controlClass} min-h-9! min-w-0 flex-1`}
          />
        ) : (
          <span className="min-w-0 flex-1 truncate text-sm font-medium">{doc.filename}</span>
        )}
        {!compact && <Pill tone="success">Uploaded</Pill>}
        <div className="flex flex-wrap items-center">
          <button
            type="button"
            className={action}
            onClick={() => open({ documentId: doc.id, page: 1 })}
          >
            <Eye aria-hidden className="size-4" />
            View
          </button>
          {!compact && (
            <button type="button" className={action} onClick={() => void download(doc.id)}>
              <Download aria-hidden className="size-4" />
              Download
            </button>
          )}
          <Pick plain label="Replace" icon={Upload} onPick={(file) => replace.mutate(file)} />
          {(compact
            ? doc.extraction === 'failed'
            : doc.extraction === 'failed' || doc.extraction === 'done') && (
            <button type="button" className={action} onClick={() => retry.mutate()}>
              <RefreshCw aria-hidden className="size-4" />
              Read again
            </button>
          )}
        </div>
        <RemoveButton label={`Delete ${doc.filename}`} onClick={() => confirmRemove(doc)} />
      </div>
      <Reading doc={doc} compact={compact} />
      {replace.isPending && (
        <p role="status" className="text-sm text-text-muted">
          Uploading…
        </p>
      )}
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
  prominent,
  dropOnlyWhenEmpty,
  compact,
}: {
  profile: Profile
  slot: string
  title: string
  compact?: boolean
  rename?: boolean
  /** A larger drop area, for the upload that fills the form. */
  prominent?: boolean
  /** Hide the drop area once a file is there; Replace is on the file row. */
  dropOnlyWhenEmpty?: boolean
}) {
  const add = useProfileChange((file: File) => uploadDocument(file, slot))
  const [over, setOver] = useState(false)
  const all = profile.documents.filter((d) => d.slot === slot)
  const current = all.filter((d) => !d.superseded)
  const older = all.filter((d) => d.superseded)

  function drop(event: DragEvent) {
    event.preventDefault()
    setOver(false)
    const file = event.dataTransfer.files[0]
    if (file) add.mutate(file)
  }

  return (
    <div className="@container w-full space-y-2" role="group" aria-label={title}>
      {!prominent && <p className="text-sm text-text-muted">{title}</p>}
      {(!dropOnlyWhenEmpty || current.length === 0) && (
        <div
          onDragOver={(event) => {
            event.preventDefault()
            setOver(true)
          }}
          onDragLeave={() => setOver(false)}
          onDrop={drop}
          className={`flex flex-col gap-2 rounded-lg border border-dashed px-3 ${prominent ? 'py-5' : 'py-2.5'} @md:flex-row @md:items-center @md:justify-between ${
            over ? 'border-accent bg-accent/10' : 'border-border-strong bg-surface-muted'
          }`}
        >
          <p className={prominent ? 'text-sm font-medium' : 'text-sm'}>
            {add.isPending ? 'Uploading…' : 'Drop a file, choose one or take a photo'}
          </p>
          <div className="flex flex-wrap gap-2">
            <Pick
              camera
              label="Take photo"
              icon={Camera}
              busy={add.isPending}
              onPick={(f) => add.mutate(f)}
            />
            <Pick
              label="Choose file"
              icon={Upload}
              busy={add.isPending}
              onPick={(f) => add.mutate(f)}
            />
          </div>
        </div>
      )}
      {current.length > 0 ? (
        <ul className="space-y-1.5">
          {current.map((doc, index) => (
            <Entry
              key={doc.id}
              doc={doc}
              rename={rename}
              compact={compact}
              older={index === 0 ? older : []}
            />
          ))}
        </ul>
      ) : (
        <p className="text-xs text-text-muted">Optional. PDF or photo.</p>
      )}
      {add.error && <Notice tone="danger">{add.error.message}</Notice>}
    </div>
  )
}

/**
 * The upload that fills a tab: the first thing on it, so nothing has to be typed from scratch.
 * The document is read on upload (text layer, then OCR) and the values land in the form below
 * marked as read, for you to check and save.
 */
export function FillPanel({
  profile,
  slot,
  title,
  note,
  nested,
}: {
  profile: Profile
  slot: string
  title: string
  note?: string
  /** Inside another card or an open row: a light tinted block rather than a card. */
  nested?: boolean
}) {
  const hint =
    note ?? 'Upload it and the values are read for you. Check what was filled, then save.'
  if (nested) {
    const filed = profile.documents.some((d) => d.slot === slot && !d.superseded)
    return (
      <div className="space-y-2 rounded-lg bg-accent/10 px-3 py-2">
        {!filed && (
          <div className="flex items-start gap-2">
            <ScanText aria-hidden className="mt-0.5 size-4 shrink-0 text-accent" />
            <div>
              <p className="text-sm font-medium">Fill from {title}</p>
              <p className="text-xs text-text-muted">{hint}</p>
            </div>
          </div>
        )}
        <Documents
          profile={profile}
          slot={slot}
          title={title}
          prominent
          dropOnlyWhenEmpty
          compact
        />
      </div>
    )
  }
  return (
    <Panel
      tone="accent"
      title={`Fill from ${title}`}
      note={hint}
      icon={<ScanText aria-hidden className="mt-1 size-5 shrink-0 text-accent" />}
    >
      <Documents profile={profile} slot={slot} title={title} prominent dropOnlyWhenEmpty />
    </Panel>
  )
}
