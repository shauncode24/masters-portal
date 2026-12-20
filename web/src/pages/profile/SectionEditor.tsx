// Correcting a syllabus section in place: its paragraphs and table cells.
import { useEffect, useState } from 'react'
import { rowControl } from '../../components/rows'
import { Button, Notice } from '../../components/ui'
import { useEditSection, type Block, type SectionDetail } from '../../lib/syllabus'

const control = `${rowControl} field-sizing-content py-2 text-compact!`

/** Emptied lines, rows and blocks are dropped. */
function tidy(blocks: Block[]): Block[] {
  return blocks
    .map((block) => ({
      ...block,
      lines: (block.lines ?? []).map((line) => line.trim()).filter(Boolean),
      rows: (block.rows ?? []).filter((row) => row.some((cell) => cell.text.trim())),
    }))
    .filter((block) =>
      block.kind === 'table' ? block.rows.length > 0 : block.heading || block.lines.length > 0,
    )
}

export function SectionEditor({
  section,
  onClose,
  onDirty,
}: {
  section: SectionDetail
  onClose: () => void
  onDirty?: (dirty: boolean) => void
}) {
  // A section without a layout is edited as its plain text.
  const [blocks, setBlocks] = useState<Block[]>(() =>
    section.blocks?.length
      ? section.blocks
      : [{ kind: 'text', heading: '', lines: section.body.split('\n'), rows: [] }],
  )
  const save = useEditSection(section.id)
  const [first] = useState(blocks)
  useEffect(() => {
    onDirty?.(blocks !== first)
    return () => onDirty?.(false)
  }, [blocks, first, onDirty])
  const change = (index: number, patch: Partial<Block>) =>
    setBlocks(blocks.map((block, i) => (i === index ? { ...block, ...patch } : block)))

  return (
    <div className="space-y-3">
      <div className="max-h-[32rem] space-y-3 overflow-auto">
        {blocks.map((block, index) =>
          block.kind === 'table' ? (
            <div key={index} className="space-y-1 overflow-x-auto">
              <table className="w-full border-collapse bg-surface">
                <tbody>
                  {(block.rows ?? []).map((row, r) => (
                    <tr key={r}>
                      {row.map((cell, c) => (
                        <td key={c} colSpan={cell.span} className="min-w-16 p-0.5 align-top">
                          <textarea
                            aria-label={`Row ${r + 1}, column ${c + 1}`}
                            rows={1}
                            value={cell.text}
                            onChange={(event) =>
                              change(index, {
                                rows: (block.rows ?? []).map((line, i) =>
                                  i === r
                                    ? line.map((old, j) =>
                                        j === c ? { ...old, text: event.target.value } : old,
                                      )
                                    : line,
                                ),
                              })
                            }
                            className={control}
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              <button
                type="button"
                onClick={() => {
                  const rows = block.rows ?? []
                  const last = rows[rows.length - 1]
                  change(index, { rows: [...rows, last.map((cell) => ({ ...cell, text: '' }))] })
                }}
                className="min-h-8 text-compact text-text-muted hover:text-text"
              >
                Add row
              </button>
            </div>
          ) : (
            <div key={index} className="space-y-1">
              {block.heading && (
                <input
                  aria-label="Heading"
                  value={block.heading}
                  onChange={(event) => change(index, { heading: event.target.value })}
                  className={`${control} font-medium`}
                />
              )}
              <textarea
                aria-label={block.heading || 'Text'}
                rows={2}
                value={(block.lines ?? []).join('\n')}
                onChange={(event) => change(index, { lines: event.target.value.split('\n') })}
                className={control}
              />
            </div>
          ),
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {section.edited && (
          <button
            type="button"
            disabled={save.isPending}
            onClick={() =>
              window.confirm('Discard your edits and show the original?') &&
              save.mutate(null, { onSuccess: onClose })
            }
            className="min-h-8 text-compact text-text-muted hover:text-danger"
          >
            Restore original
          </button>
        )}
        <span className="flex-1" />
        <Button variant="secondary" size="sm" onClick={onClose}>
          Cancel
        </Button>
        <Button
          size="sm"
          busy={save.isPending}
          onClick={() => save.mutate(tidy(blocks), { onSuccess: onClose })}
        >
          Save
        </Button>
      </div>
      {save.error && <Notice tone="danger">{save.error.message}</Notice>}
    </div>
  )
}
