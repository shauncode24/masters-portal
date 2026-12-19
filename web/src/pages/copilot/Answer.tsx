// An answer as plain formatted text: paragraphs, "- " lists, **bold** and numbered citations.
// Nothing in it becomes HTML, an image or a link; the only links are the server's own citations.
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { Source } from '../../lib/copilot'

const TOKEN = /(\*\*[^*]+\*\*|\[(?:[PTVFA]\d+)(?:\s*,\s*[PTVFA]\d+)*\])/

function inline(text: string, sources: Source[]): ReactNode[] {
  return text.split(TOKEN).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) return <strong key={index}>{part.slice(2, -2)}</strong>
    if (index % 2 === 1 && part.startsWith('[')) {
      return part
        .slice(1, -1)
        .split(',')
        .map((ref) => {
          const at = sources.findIndex((s) => s.ref === ref.trim())
          const source = sources[at]
          if (!source || !source.to.startsWith('/')) return null
          return (
            <Link
              key={`${index}-${source.ref}`}
              to={source.to}
              title={source.label}
              aria-label={`Source ${at + 1}: ${source.label}`}
              className="ml-0.5 inline-flex min-w-4 justify-center rounded bg-accent/12 px-1 align-super text-[10px] leading-4 font-semibold text-accent"
            >
              {at + 1}
            </Link>
          )
        })
    }
    return part
  })
}

export function Answer({ text, sources = [] }: { text: string; sources?: Source[] }) {
  const blocks: ReactNode[] = []
  let list: string[] = []
  const flush = () => {
    if (!list.length) return
    blocks.push(
      <ul key={blocks.length} className="list-disc space-y-1 pl-5">
        {list.map((item, index) => (
          <li key={index}>{inline(item, sources)}</li>
        ))}
      </ul>,
    )
    list = []
  }
  for (const line of text.split('\n')) {
    const bullet = /^\s*(?:[-*•]|\d+\.)\s+(.*)$/.exec(line)
    if (bullet) {
      list.push(bullet[1]!)
      continue
    }
    flush()
    if (line.trim()) blocks.push(<p key={blocks.length}>{inline(line.replace(/^#+\s*/, ''), sources)}</p>)
  }
  flush()
  return <div className="space-y-2 break-words">{blocks}</div>
}
