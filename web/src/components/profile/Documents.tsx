// The files attached to one part of the profile.
import {
  Camera,
  Download,
  Eye,
  FileText,
  LoaderCircle,
  Pencil,
  RefreshCw,
  ScanText,
  Upload,
} from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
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
import { Panel } from '../rows'
import { Button, controlClass, Notice } from '../ui'
import { useViewer } from './viewerContext'

const ACCEPT = 'application/pdf,image/*,.heic,.heif'
const action = 'inline-flex min-h-9 items-center gap-1 px-2 text-compact font-medium text-accent'
const path = (id: string) => ({ params: { path: { document_id: id } } })

const OUTCOME = { applied: 'filled in', kept: 'your value was kept', invalid: 'not used' }

/** What was read from the file, as printed there, so it can be compared after a correction. */
function ValuesRead({ doc }: { doc: Doc }) {
  const [open, setOpen] = useState(false)
  const read = useQuery({
    // A re-read takes this off the screen while it runs, so it is fetched again afterwards.
    queryKey: ['extraction', doc.id],
    queryFn: () => call(api.GET('/api/documents/{document_id}/extraction', path(doc.id))),
    enabled: open,
    staleTime: 0,
  })
  return (
    <details className="text-sm" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="min-h-11 cursor-pointer py-2 text-text-muted lg:min-h-9">Values read from this file</summary>
      {read.error ? (
        <Notice tone="danger">{read.error.message}</Notice>
      ) : !read.data ? (
        <p className="text-compact text-text-muted">Loading…</p>
      ) : !read.data.length ? (
        <p className="text-compact text-text-muted">No values were read from it.</p>
      ) : (
        <dl className="divide-y divide-border">
          {read.data.map((v, i) => (
            <div key={i} className="flex flex-wrap justify-between gap-x-4 py-1 text-compact">
              <dt className="text-text-muted">{v.label}</dt>
              <dd className="min-w-0 break-words">
                {v.value} <span className="text-xs text-text-muted">· {OUTCOME[v.status]}</span>
              </dd>
            </div>
          ))}
        </dl>
      )}
    </details>
  )
}

/** The heading of every place that takes a file, on a tinted background set by the caller. */
function UploadHeading({ title, note }: { title: string; note: string }) {
  return (
    <div className="flex items-start gap-3">
      <ScanText aria-hidden className="mt-1 size-5 shrink-0 text-accent" />
      <div className="min-w-0 space-y-0.5">
        <p className="font-serif text-lg font-medium leading-snug">{title}</p>
        <p className="text-compact text-text-muted">{note}</p>
      </div>
    </div>
  )
}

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
          size="sm"
          onClick={() => input.current?.click()}
        >
          <Icon aria-hidden className="size-4" />
          {label}
        </Button>
      )}
    </>
  )
}

/** What is worth saying under a file: progress and problems, not success counts. */
const ALL_WELL = /^(Filled (\d+) of \2 values\. Check them against the document\.$|\d+ sections found)/

export function Reading({ doc }: { doc: Doc }) {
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
    if (ALL_WELL.test(doc.extraction_note)) return null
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

/** One file, the same everywhere: its name, what can be done with it, and any problem. */
function Entry({ doc, older }: { doc: Doc; older: Doc[] }) {
  const open = useViewer()
  const [title, setTitle] = useState(doc.title)
  const [renaming, setRenaming] = useState(false)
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

  function finishRename() {
    setRenaming(false)
    if (title.trim() && title !== doc.title) retitle.mutate()
    else setTitle(doc.title)
  }

  return (
    <li className="space-y-1">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
        <FileText aria-hidden className="size-4 shrink-0 text-text-muted" />
        {renaming ? (
          <input
            aria-label={`Title of ${doc.filename}`}
            value={title}
            autoFocus
            onChange={(event) => setTitle(event.target.value)}
            onBlur={finishRename}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return
              // Otherwise Enter would also save the form around the file.
              event.preventDefault()
              event.currentTarget.blur()
            }}
            className={`${controlClass} min-h-9! min-w-0 flex-1 text-compact`}
          />
        ) : (
          <span className="flex min-w-0 flex-1 items-center gap-1">
            <span className="min-w-0 truncate text-compact font-medium">{doc.title}</span>
            <button
              type="button"
              aria-label={`Rename ${doc.filename}`} title={`Rename ${doc.filename}`}
              onClick={() => setRenaming(true)}
              className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-text-muted hover:text-text"
            >
              <Pencil aria-hidden className="size-4" />
            </button>
          </span>
        )}
        <div className="flex flex-wrap items-center">
          <button
            type="button"
            className={action}
            onClick={() => open({ documentId: doc.id, page: 1 })}
          >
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
              {doc.slot === 'syllabus' ? 'Split again' : 'Read again'}
            </button>
          )}
        </div>
        <RemoveButton label={`Delete ${doc.filename}`} onClick={() => confirmRemove(doc)} />
      </div>
      <Reading doc={doc} />
      {doc.extraction === 'done' && doc.slot !== 'syllabus' && <ValuesRead doc={doc} />}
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

/**
 * A drop area with the files under it. On its own it is a card with the upload heading; `bare`
 * leaves both to a surrounding card that already has them.
 */
export function Documents({
  profile,
  slot,
  title,
  note = 'PDF or photo. Optional.',
  bare,
}: {
  profile: Profile
  slot: string
  title: string
  note?: string
  bare?: boolean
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

  const files = (
    <div
      className="@container w-full space-y-2 py-1"
      role="group"
      aria-label={title}
      onDragOver={(event) => {
        event.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={drop}
    >
      {current.length === 0 && (
      <div
        className={`flex flex-col gap-2 rounded-lg border border-dashed px-3 py-2 @md:flex-row @md:items-center @md:justify-between ${
          over ? 'border-accent bg-accent/10' : 'border-border-strong bg-surface-muted'
        }`}
      >
        <p className="text-sm">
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
      {current.length > 0 && (
        <ul className="space-y-2">
          {current.map((doc, index) => (
            <Entry key={doc.id} doc={doc} older={index === 0 ? older : []} />
          ))}
        </ul>
      )}
      {current.length > 0 && (
        <div className={over ? 'rounded-lg bg-accent/10' : ''}>
          <Pick label="Add another file" icon={Upload} busy={add.isPending} onPick={(f) => add.mutate(f)} />
        </div>
      )}
      {add.error && <Notice tone="danger">{add.error.message}</Notice>}
    </div>
  )
  if (bare) return files
  return (
    <div className="w-full overflow-hidden rounded-lg border border-border bg-surface">
      <div className="border-b border-border bg-accent/10 px-4 py-3">
        <UploadHeading title={title} note={note} />
      </div>
      <div className="px-4 py-1">{files}</div>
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
  /** Inside another card or an open row: it cannot be folded on its own. */
  nested?: boolean
}) {
  const hint =
    note ?? 'Upload it and the values are read for you. Check what was filled, then save.'
  if (nested) {
    return <Documents profile={profile} slot={slot} title={`Fill from ${title}`} note={hint} />
  }
  return (
    <Panel
      tone="accent"
      title={`Fill from ${title}`}
      note={hint}
      icon={<ScanText aria-hidden className="mt-1 size-5 shrink-0 text-accent" />}
    >
      <Documents profile={profile} slot={slot} title={title} bare />
    </Panel>
  )
}
