// In-app reminders: tasks whose reminder time has come, worked out by the server in each task's own time zone.
import { Bell, X } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { formatDay, useReminders } from '../lib/planner'

const KEY = 'dismissed-reminders'
const read = (): string[] => {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? '[]') as string[]
  } catch {
    return []
  }
}

export function Reminders() {
  const { data } = useReminders()
  const [dismissed, setDismissed] = useState(read)
  const due = (data ?? []).filter((r) => !dismissed.includes(`${r.task_id}:${r.remind_at}`))
  if (!due.length) return null

  const dismiss = (key: string) => {
    const next = [...dismissed, key]
    sessionStorage.setItem(KEY, JSON.stringify(next))
    setDismissed(next)
  }
  return (
    <ul aria-label="Reminders" className="space-y-2">
      {due.map((r) => {
        const key = `${r.task_id}:${r.remind_at}`
        return (
          <li key={key} role="status" className="flex items-center gap-3 rounded-lg bg-warning/15 px-3 py-2 text-compact text-warning">
            <Bell aria-hidden className="size-4 shrink-0" />
            <span className="min-w-0 flex-1">
              <Link to="/calendar" className="font-medium underline">{r.title}</Link>
              {' · due '}
              {formatDay(r.due_date)}
              {r.due_time ? `, ${r.due_time.slice(0, 5)} (${r.timezone})` : ''}
            </span>
            <button type="button" aria-label={`Dismiss reminder: ${r.title}`} title={`Dismiss reminder: ${r.title}`} onClick={() => dismiss(key)} className="flex size-9 items-center justify-center">
              <X aria-hidden className="size-4" />
            </button>
          </li>
        )
      })}
    </ul>
  )
}
