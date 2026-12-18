import { COUNTRIES } from '../lib/countries'
import { useAccount, useUpdateMe } from '../lib/me'

/** The US / Germany switch in the top bar, on every page and screen size. */
export function CountryToggle() {
  const selected = useAccount().preferences.country
  const update = useUpdateMe()
  return (
    <div
      role="group"
      aria-label="Country"
      className="flex gap-0.5 rounded-lg border border-border bg-surface-muted p-0.5"
    >
      {COUNTRIES.map(({ code, name }) => (
        <button
          key={code}
          type="button"
          aria-pressed={selected === code}
          onClick={() => selected !== code && update.mutate({ country: code })}
          className={`flex min-h-10 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium transition-colors duration-150 lg:min-h-8 lg:px-3 ${
            selected === code ? 'bg-surface text-text shadow-card' : 'text-text-muted'
          }`}
        >
          <span
            aria-hidden
            className={`hidden size-1.5 rounded-full lg:block ${selected === code ? 'bg-accent' : 'bg-border-strong'}`}
          />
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
