// A syllabus for a subject that has none: a section left over from the uploaded file, text
// pasted in, or text read from a picture.
import { useEffect, useState, type ChangeEvent } from 'react'
import { rowControl } from '../../components/rows'
import { Button, Notice } from '../../components/ui'
import {
  useAddTyped,
  useLink,
  usePreviewTyped,
  useReadTyped,
  type CourseRow,
  type Section,
} from '../../lib/syllabus'
import { Printed } from './SyllabusText'

export function AddSyllabus({
  course,
  spare,
  onDirty,
}: {
  course: CourseRow
  spare: Section[]
  /** Told whether something typed is waiting to be saved. */
  onDirty?: (dirty: boolean) => void
}) {
  const [text, setText] = useState('')
  useEffect(() => {
    onDirty?.(Boolean(text.trim()))
    return () => onDirty?.(false)
  }, [text, onDirty])
  const read = useReadTyped()
  const preview = usePreviewTyped()
  const save = useAddTyped()
  const link = useLink()
  const error = read.error ?? preview.error ?? save.error ?? link.error

  const change = (next: string) => {
    setText(next)
    preview.reset()
  }
  const pick = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) read.mutate(file, { onSuccess: (found) => change([text, found.text].filter(Boolean).join('\n')) })
  }

  return (
    <div className="space-y-2 rounded-lg bg-surface-muted px-3 py-3">
      {spare.length > 0 && (
        <select
          aria-label="Use a section from your file"
          value=""
          disabled={link.isPending}
          onChange={(event) => link.mutate({ id: event.target.value, courseId: course.id })}
          className={`${rowControl} sm:max-w-md`}
        >
          <option value="">Use a section from your file…</option>
          {spare.map((s) => (
            <option key={s.id} value={s.id}>
              {[s.code, s.title].filter(Boolean).join(' · ')}
            </option>
          ))}
        </select>
      )}
      <textarea
        aria-label="Syllabus text"
        value={text}
        rows={6}
        placeholder="Paste the syllabus text here, or read it from a picture below."
        onChange={(event) => change(event.target.value)}
        className={`${rowControl} py-2`}
      />
      <div className="flex flex-wrap items-center gap-2">
        <label className="cursor-pointer text-compact font-medium text-accent">
          {read.isPending ? 'Reading…' : 'Read an image or PDF'}
          <input
            type="file"
            accept="image/*,application/pdf,.heic"
            disabled={read.isPending}
            onChange={pick}
            className="sr-only"
          />
        </label>
        <span className="flex-1" />
        <Button
          variant="secondary"
          size="sm"
          busy={preview.isPending}
          disabled={!text.trim()}
          onClick={() => preview.mutate(text)}
        >
          Preview
        </Button>
        <Button
          size="sm"
          busy={save.isPending}
          disabled={!text.trim()}
          onClick={() => save.mutate({ courseId: course.id, text })}
        >
          Save syllabus
        </Button>
      </div>
      {preview.data && (
        <div className="max-h-[28rem] space-y-3 overflow-auto">
          {preview.data.length ? (
            preview.data.map((block, index) => <Printed key={index} block={block} />)
          ) : (
            <p className="text-sm text-text-muted">No syllabus text was found in this.</p>
          )}
        </div>
      )}
      {error && <Notice tone="danger">{error.message}</Notice>}
    </div>
  )
}
