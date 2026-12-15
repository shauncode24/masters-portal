import { Button, Card } from '../../components/ui'
import { setTheme, useThemeChoice, type ThemeChoice } from '../../lib/theme'

const CHOICES: [ThemeChoice, string][] = [
  ['light', 'Light'],
  ['dark', 'Dark'],
  ['system', 'Same as device'],
]

export function AppearanceSection() {
  const current = useThemeChoice()
  return (
    <Card title="Appearance">
      <div role="group" aria-label="Theme" className="flex flex-wrap gap-2">
        {CHOICES.map(([value, label]) => (
          <Button
            key={value}
            variant={current === value ? 'primary' : 'secondary'}
            aria-pressed={current === value}
            onClick={() => setTheme(value)}
          >
            {label}
          </Button>
        ))}
      </div>
    </Card>
  )
}
