import { Check } from 'lucide-react'
import { COUNTRIES } from '../lib/countries'
import { useAccount, useUpdateMe } from '../lib/me'

export function CountryToggle() {
  const selected = useAccount().preferences.country
  const update = useUpdateMe()

  return (
    <div role="group" aria-label="Country" className="flex rounded-lg border border-border">
      {COUNTRIES.map(({ code, name }) => (
        <button
          key={code}
          type="button"
          aria-pressed={selected === code}
          onClick={() => selected !== code && update.mutate({ country: code })}
          className={`inline-flex min-h-11 items-center gap-1 rounded-lg px-2 min-[360px]:px-3 text-sm font-medium transition-colors duration-150 ${
            selected === code ? 'bg-accent text-on-accent' : 'text-text-muted'
          }`}
        >
          {selected === code && <Check aria-hidden className="size-4" />}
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
