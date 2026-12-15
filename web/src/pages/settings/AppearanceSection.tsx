import { Panel, SettingRow } from '../../components/layout'
import { setTheme, useThemeChoice, type ThemeChoice } from '../../lib/theme'

const CHOICES: [ThemeChoice, string][] = [
  ['light', 'Light'],
  ['dark', 'Dark'],
  ['system', 'Same as device'],
]

export function AppearanceSection() {
  const current = useThemeChoice()
  return (
    <Panel title="Appearance" note="Colours follow the theme file; this only picks light or dark.">
      <SettingRow title="Theme" note="Same as device follows your system setting.">
        <div role="group" aria-label="Theme" className="inline-flex rounded-lg border border-border-strong p-0.5">
          {CHOICES.map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={current === value}
              onClick={() => setTheme(value)}
              className={`min-h-8 rounded-md px-3 text-[13px] font-medium ${current === value ? 'bg-surface-muted text-text shadow-sm' : 'text-text-muted hover:text-text'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </SettingRow>
    </Panel>
  )
}
