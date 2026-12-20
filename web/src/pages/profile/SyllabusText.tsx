// A syllabus laid out as printed: paragraphs and tables.
import type { Block } from '../../lib/syllabus'

/** A table or some paragraphs of the syllabus. */
export function Printed({ block }: { block: Block }) {
  if (block.kind === 'table') {
    return (
      <div className="overflow-x-auto">
        <table className="w-full border-collapse bg-surface text-left text-compact">
          <tbody>
            {(block.rows ?? []).map((row, r) => (
              <tr key={r} className={r === 0 ? 'bg-accent/10 font-medium' : ''}>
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
      {block.heading && <h4 className="font-serif text-base font-medium">{block.heading}</h4>}
      {(block.lines ?? []).map((line, i) => (
        <p key={i}>{line}</p>
      ))}
    </div>
  )
}
