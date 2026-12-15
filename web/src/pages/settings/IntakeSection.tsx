import { useState, type FormEvent } from 'react'
import { Button, Card, controlClass, Notice } from '../../components/ui'
import type { Country } from '../../lib/api'
import { COUNTRIES, TERMS, termName } from '../../lib/countries'
import { useAccount, useUpdateMe } from '../../lib/me'

type Term = (typeof TERMS)[number]

function CountryIntake({ country, name }: { country: Country; name: string }) {
  const saved = useAccount().preferences.intake?.[country]
  const update = useUpdateMe()
  const [term, setTerm] = useState<Term | ''>(saved?.term ?? '')
  const [year, setYear] = useState(saved ? String(saved.year) : '')
  const firstYear = new Date().getFullYear()
  const years = [...new Set([...(saved ? [saved.year] : []), ...[0, 1, 2, 3, 4].map((n) => firstYear + n)])]

  function save(event: FormEvent) {
    event.preventDefault()
    update.mutate({
      intake: { [country]: term && year ? { term, year: Number(year) } : null },
    })
  }

  return (
    <form onSubmit={save}>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">{name}</legend>
        <div className="flex flex-wrap gap-2">
          <select
            aria-label={`${name} term`}
            value={term}
            onChange={(event) => setTerm(event.target.value as Term | '')}
            className={`${controlClass} !w-auto flex-1`}
          >
            <option value="">Term not set</option>
            {TERMS.map((value) => (
              <option key={value} value={value}>
                {termName(value)}
              </option>
            ))}
          </select>
          <select
            aria-label={`${name} year`}
            value={year}
            onChange={(event) => setYear(event.target.value)}
            className={`${controlClass} !w-auto flex-1`}
          >
            <option value="">Year not set</option>
            {years.sort().map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
          <Button
            type="submit"
            variant="secondary"
            busy={update.isPending}
            // A term without a year, or the reverse, means nothing.
            disabled={Boolean(term) !== Boolean(year)}
          >
            Save
          </Button>
        </div>
        {update.isSuccess && <Notice tone="success">Saved.</Notice>}
        {update.error && <Notice tone="danger">{update.error.message}</Notice>}
      </fieldset>
    </form>
  )
}

export function IntakeSection() {
  return (
    <Card title="Target intake">
      <p className="text-sm text-text-muted">Set separately for each country.</p>
      {COUNTRIES.map(({ code, name }) => (
        <CountryIntake key={code} country={code} name={name} />
      ))}
    </Card>
  )
}
