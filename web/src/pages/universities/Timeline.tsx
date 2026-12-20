// Every application deadline still ahead, as stops on one line, nearest first.
import { Link } from 'react-router'
import { Panel } from '../../components/layout'
import { daysWords, formatDay, SETTLED, type ProgrammeRow } from '../../lib/planner'

/** As in the cards: from here a deadline is shown as close. */
const CLOSE = 35

export function Timeline({ programmes }: { programmes: ProgrammeRow[] }) {
  const open = programmes.filter((p) => p.status !== 'archived' && !SETTLED.includes(p.status))
  const ahead = open
    .filter((p) => p.deadline && p.days_left !== null && p.days_left >= 0)
    .sort((a, b) => a.deadline!.localeCompare(b.deadline!))
  const undated = open.filter((p) => !p.deadline).length
  if (!ahead.length && !undated) return null

  // One deadline needs no timeline.
  if (ahead.length === 1) {
    const [p] = ahead
    return (
      <Link to={`/universities/${p.id}`} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-lg border border-border bg-surface px-3 py-2 text-compact hover:border-accent">
        <span className="text-xs text-text-muted">Next application deadline</span>
        <span className="font-medium tabular-nums">{formatDay(p.deadline)}</span>
        <span className={`text-xs ${p.days_left! <= CLOSE ? 'text-danger' : 'text-text-muted'}`}>{daysWords(p.days_left!)}</span>
        <span className="min-w-0 truncate">{p.university.name} · {p.name}</span>
        {undated > 0 && <span className="ml-auto text-xs text-text-muted">{undated} without a deadline</span>}
      </Link>
    )
  }

  return (
    <Panel title="Application deadlines" aside={undated > 0 && `${undated} without a deadline`}>
      {ahead.length ? (
        // Scrolls sideways only when the stops no longer fit.
        <ol aria-label="Upcoming application deadlines" className="flex flex-col overflow-y-hidden pb-1 sm:flex-row sm:overflow-x-auto">
          {ahead.map((p, i) => {
            const close = p.days_left! <= CLOSE
            return (
              <li key={p.id} className="min-w-0 flex-1 sm:min-w-36">
                <Link to={`/universities/${p.id}`} className="block rounded-lg py-1 hover:bg-surface-muted">
                  <span className="block px-2 text-compact font-medium tabular-nums">{formatDay(p.deadline)}</span>
                  <span className={`block px-2 text-xs ${close ? 'text-danger' : 'text-text-muted'}`}>{daysWords(p.days_left!)}</span>
                  {/* The line runs from the first stop to the last. */}
                  <span aria-hidden className="relative my-2 hidden h-3 sm:block">
                    <span
                      className={`absolute top-[5px] h-0.5 bg-border-strong ${i === 0 ? 'left-3' : 'left-0'} ${i === ahead.length - 1 ? 'w-3' : 'right-0'}`}
                    />
                    <span className={`absolute top-0 left-2 size-3 rounded-full ${close ? 'bg-danger' : 'bg-accent'}`} />
                  </span>
                  <span className="block truncate px-2 text-compact" title={p.university.name}>{p.university.name}</span>
                  <span className="block truncate px-2 text-xs text-text-muted" title={p.name}>{p.name}</span>
                </Link>
              </li>
            )
          })}
        </ol>
      ) : (
        <p className="text-compact text-text-muted">No deadlines ahead. Add them on each programme to see them here.</p>
      )}
    </Panel>
  )
}
