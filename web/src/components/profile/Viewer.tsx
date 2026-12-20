// A document shown beside the form, with a tool to box an area and read just that.
import { useMutation, useQuery } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, ScanText, X } from 'lucide-react'
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { api, call } from '../../lib/api'
import type { Doc } from '../../lib/profile'
import { Button, ErrorState, Loading, Notice } from '../ui'

interface Box {
  x: number
  y: number
  width: number
  height: number
}

type FieldElement = HTMLInputElement | HTMLTextAreaElement

const NUMERIC = /^[\d.,/-]+$/

/** The last text field the user was in, so read text can be put there. */
function useLastField() {
  const [field, setField] = useState<FieldElement | null>(null)
  useEffect(() => {
    const remember = ({ target }: FocusEvent) => {
      const isText =
        target instanceof HTMLTextAreaElement ||
        (target instanceof HTMLInputElement && ['text', 'search', ''].includes(target.type))
      if (isText && target.closest('form')) setField(target)
    }
    document.addEventListener('focusin', remember)
    return () => document.removeEventListener('focusin', remember)
  }, [])
  return field?.isConnected ? field : null
}

/** Sets a React-controlled field the way typing would. */
function fill(field: FieldElement, value: string) {
  const prototype = Object.getPrototypeOf(field) as object
  Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(field, value)
  field.dispatchEvent(new Event('input', { bubbles: true }))
}

const fieldName = (field: FieldElement) =>
  field.getAttribute('aria-label') ?? field.labels?.[0]?.textContent ?? 'the selected field'

function Page({ id, page, onBox }: { id: string; page: number; onBox?: (box: Box) => void }) {
  const image = useQuery({
    queryKey: ['page', id, page],
    queryFn: async () =>
      (await call(
        api.GET('/api/documents/{document_id}/pages/{number}', {
          params: { path: { document_id: id, number: page } },
          parseAs: 'blob',
        }),
      )) as Blob,
    staleTime: Infinity,
    gcTime: 60_000,
  })
  const [url, setUrl] = useState<string>()
  const [drag, setDrag] = useState<{ from: [number, number]; box: Box }>()

  useEffect(() => {
    if (!image.data) return
    const next = URL.createObjectURL(image.data)
    setUrl(next)
    return () => URL.revokeObjectURL(next)
  }, [image.data])

  if (image.error) return <ErrorState error={image.error} onRetry={() => void image.refetch()} />
  if (!url) return <Loading label="Loading the page" />

  const at = (event: PointerEvent): [number, number] => {
    const bounds = event.currentTarget.getBoundingClientRect()
    const clamp = (value: number) => Math.min(1, Math.max(0, value))
    return [
      clamp((event.clientX - bounds.left) / bounds.width),
      clamp((event.clientY - bounds.top) / bounds.height),
    ]
  }
  const between = ([x, y]: [number, number], [u, v]: [number, number]): Box => ({
    x: Math.min(x, u),
    y: Math.min(y, v),
    width: Math.abs(u - x),
    height: Math.abs(v - y),
  })

  return (
    <div
      className={`relative select-none ${onBox ? 'cursor-crosshair touch-none' : ''}`}
      onPointerDown={(event) => {
        if (!onBox) return
        event.currentTarget.setPointerCapture(event.pointerId)
        const from = at(event)
        setDrag({ from, box: between(from, from) })
      }}
      onPointerMove={(event) =>
        drag && setDrag({ from: drag.from, box: between(drag.from, at(event)) })
      }
      onPointerUp={() => {
        if (drag && drag.box.width > 0.01 && drag.box.height > 0.005) onBox?.(drag.box)
        setDrag(undefined)
      }}
    >
      <img src={url} alt={`Page ${page}`} draggable={false} className="w-full" />
      {drag && (
        <span
          className="pointer-events-none absolute border-2 border-accent"
          style={{
            left: `${drag.box.x * 100}%`,
            top: `${drag.box.y * 100}%`,
            width: `${drag.box.width * 100}%`,
            height: `${drag.box.height * 100}%`,
          }}
        />
      )}
    </div>
  )
}

export function Viewer({
  doc,
  page,
  onPage,
  onClose,
}: {
  doc: Doc
  page: number
  onPage: (page: number) => void
  onClose: () => void
}) {
  const [selecting, setSelecting] = useState(false)
  const panel = useRef<HTMLElement>(null)
  const field = useLastField()
  const read = useMutation({
    mutationFn: (box: Box) =>
      call(
        api.POST('/api/documents/{document_id}/read-region', {
          params: { path: { document_id: doc.id } },
          body: { page, ...box },
        }),
      ),
  })
  const text = read.data?.text

  useEffect(() => {
    panel.current?.scrollIntoView?.({ block: 'nearest' })
    read.reset()
    // Only when another document or page is shown.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc.id, page])

  return (
    <section
      ref={panel}
      aria-label={`Document ${doc.filename}`}
      className="space-y-3 rounded-2xl border border-border bg-surface p-4 shadow-card"
    >
      <div className="flex items-center gap-2">
        <h2 className="min-w-0 flex-1 truncate text-base font-semibold">
          {doc.filename}, page {page}
        </h2>
        <button type="button" aria-label="Close document" title="Close document" onClick={onClose} className="size-11">
          <X aria-hidden className="mx-auto size-5" />
        </button>
      </div>
      <div className="max-h-[70dvh] overflow-auto rounded-lg border-2 border-dashed border-border-strong bg-surface-muted">
        <Page id={doc.id} page={page} onBox={selecting ? (box) => read.mutate(box) : undefined} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {doc.page_count > 1 && (
          <span className="flex items-center">
            <button
              type="button"
              aria-label="Previous page" title="Previous page"
              disabled={page <= 1}
              onClick={() => onPage(page - 1)}
              className="size-11 disabled:opacity-40"
            >
              <ChevronLeft aria-hidden className="mx-auto size-5" />
            </button>
            <span className="text-sm tabular-nums">
              {page} of {doc.page_count}
            </span>
            <button
              type="button"
              aria-label="Next page"
              disabled={page >= doc.page_count}
              onClick={() => onPage(page + 1)}
              className="size-11 disabled:opacity-40"
            >
              <ChevronRight aria-hidden className="mx-auto size-5" />
            </button>
          </span>
        )}
        <Button
          variant={selecting ? 'primary' : 'secondary'}
          aria-pressed={selecting}
          onClick={() => setSelecting(!selecting)}
        >
          <ScanText aria-hidden className="size-4" />
          Box a region to read
        </Button>
      </div>
      {selecting && (
        <p className="text-xs text-text-muted">Drag a box around the text you want.</p>
      )}
      <div aria-live="polite" className="space-y-2">
        {read.isPending && <Loading label="Reading the area" />}
        {read.error && <Notice tone="danger">{read.error.message}</Notice>}
        {text === '' && <Notice tone="danger" persistent>No text was found there.</Notice>}
        {text && (
          <div className="space-y-2 rounded-lg border border-border p-2">
            <p className="whitespace-pre-wrap break-words text-sm">{text}</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => void navigator.clipboard.writeText(text)}>
                Copy
              </Button>
              {field && (
                <Button
                  variant="secondary"
                  onClick={() => {
                    const oneLine = text.replace(/\s+/g, ' ').trim()
                    // Stray spaces are common in OCR of figures.
                    const tight = oneLine.replace(/\s/g, '')
                    fill(field, NUMERIC.test(tight) ? tight : oneLine)
                  }}
                >
                  Put in {fieldName(field)}
                </Button>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
