import { LayoutDashboard, Target } from 'lucide-react'
import { Link } from 'react-router'
import { buttonClass, EmptyState } from '../components/ui'
import { countryName, termName } from '../lib/countries'
import { useAccount } from '../lib/me'

export function Dashboard() {
  const { preferences } = useAccount()
  const country = countryName(preferences.country)
  const intake = preferences.intake?.[preferences.country]

  if (!intake) {
    return (
      <EmptyState
        icon={Target}
        title={`Choose your intake for ${country}`}
        action={
          <Link to="/settings" className={buttonClass()}>
            Choose intake
          </Link>
        }
      >
        It decides which deadlines matter and how your timeline is built. You can change it later.
      </EmptyState>
    )
  }

  return (
    <EmptyState icon={LayoutDashboard} title={`${country}, ${termName(intake.term)} ${intake.year}`}>
      Deadlines, applications, missing items and budget will appear here as those parts are built.
    </EmptyState>
  )
}
