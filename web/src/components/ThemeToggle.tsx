import { Moon, Sun } from 'lucide-react'
import { setTheme, useTheme } from '../lib/theme'

export function ThemeToggle({ className = '' }: { className?: string }) {
  const theme = useTheme()
  const next = theme === 'dark' ? 'light' : 'dark'
  const Icon = theme === 'dark' ? Sun : Moon
  return (
    <button
      type="button"
      aria-label={`Switch to ${next} mode`}
      title={`Switch to ${next} mode`}
      onClick={() => setTheme(next)}
      className={`flex size-11 shrink-0 items-center justify-center rounded-lg border border-border ${className}`}
    >
      <Icon aria-hidden className="size-5" />
    </button>
  )
}
