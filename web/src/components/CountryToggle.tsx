import { COUNTRIES } from '../lib/countries'
import { useAccount, useUpdateMe } from '../lib/me'

/** `segmented` is the small switch in the desktop top bar; the default is the page-header pair. */
export function CountryToggle({ segmented = false }: { segmented?: boolean }) {
  const selected = useAccount().preferences.country
  const update = useUpdateMe()
  // Germany first in page headers, as in the designs; the top bar lists US first.
  const list = segmented ? COUNTRIES : [...COUNTRIES].reverse()

  return (
    <div
      role="group"
      aria-label="Country"
      className={segmented ? 'flex gap-0.5 rounded-lg border border-border bg-surface-muted p-0.5' : 'flex gap-2'}
    >
      {list.map(({ code, name }) => (
        <button
          key={code}
          type="button"
          aria-pressed={selected === code}
          onClick={() => selected !== code && update.mutate({ country: code })}
          className={
            segmented
              ? `flex min-h-8 items-center gap-1.5 rounded-md px-3 text-[13px] font-medium transition-colors duration-150 ${
                  selected === code ? 'bg-surface text-text shadow-card' : 'text-text-muted'
                }`
              : `min-h-11 min-w-11 rounded-lg border px-4 text-sm font-medium transition-colors duration-150 ${
                  selected === code ? 'border-text bg-text text-surface' : 'border-border-strong bg-surface'
                }`
          }
        >
          {segmented && (
            <span
              aria-hidden
              className={`size-1.5 rounded-full ${selected === code ? 'bg-accent' : 'bg-border-strong'}`}
            />
          )}
          {name}
        </button>
      ))}
      {update.isError && (
        <span role="alert" className="sr-only">
          The country could not be saved.
        </span>
      )}
    </div>
  )
}
