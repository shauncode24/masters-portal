// A syllabus laid out as printed: paragraphs and tables.
import type { Block } from '../../lib/syllabus'

// "Module 2", "Unit III", or the usual table line: number, name, hours and course outcome.
const MODULE = /^\s*((module|unit|chapter)\b[\s:.\-]*(\d+|[ivx]+)\b|\d{1,2}\.?\s+[A-Za-z].*\s\d{1,2}\s+CO\s?\d)/i
const PART = /^\s*(module\b|course (pre-?requisites?|objectives?|outcomes?)|text ?books?|reference ?books?|term ?work|assessment|list of (experiments|tutorials))/i

export const isHeadingLine = (line: string) => MODULE.test(line) || PART.test(line)

/** A table row that opens a module: it says so, or is a whole number with hours or an outcome. */
function isModuleRow(cells: { text: string }[]) {
  const [first = '', ...rest] = cells.map((c) => c.text.trim())
  if (/^(module|unit)\b/i.test(first)) return true
  return /^\d{1,2}\.?$/.test(first) && rest.some((cell) => /^\d{1,2}$|^CO\s?\d/i.test(cell))
}

/** A table or some paragraphs of the syllabus. */
export function Printed({ block }: { block: Block }) {
  if (block.kind === 'table') {
    return (
      <div className="overflow-x-auto">
        <table className="w-full border-collapse bg-surface text-left text-compact">
          <tbody>
            {(block.rows ?? []).map((row, r) => (
              <tr key={r} className={r === 0 ? 'bg-accent/10 font-semibold' : isModuleRow(row) ? 'bg-surface-muted font-semibold' : ''}>
                {row.map((cell, c) => (
                  <td key={c} colSpan={cell.span} className="border border-border px-2 py-1 align-top">
                    {cell.text}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  }
  return (
    <div className="space-y-1 text-sm leading-relaxed">
      {block.heading && <h4 className="pt-1 font-serif text-base font-semibold">{block.heading}</h4>}
      {(block.lines ?? []).map((line, i) => (
        <p key={i} className={isHeadingLine(line) ? 'pt-1 font-semibold' : ''}>{line}</p>
      ))}
    </div>
  )
}
