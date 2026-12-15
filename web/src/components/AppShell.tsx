import {
  CalendarDays,
  GraduationCap,
  LayoutDashboard,
  Menu,
  Settings,
  Sparkles,
  User,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'
import { CountryToggle } from './CountryToggle'
import { InstallHint } from './InstallHint'

interface Destination {
  to: string
  label: string
  icon: LucideIcon
}

/** Bottom tabs on phones. */
const MAIN: Destination[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/profile', label: 'Profile', icon: User },
  { to: '/universities', label: 'Universities', icon: GraduationCap },
  { to: '/calendar', label: 'Calendar', icon: CalendarDays },
  { to: '/finance', label: 'Finance', icon: Wallet },
]

/** In the top menu on phones; the desktop sidebar lists all seven together. */
const MORE: Destination[] = [
  { to: '/copilot', label: 'Copilot', icon: Sparkles },
  { to: '/settings', label: 'Settings', icon: Settings },
]

const ALL = [...MAIN, ...MORE]

function SideLink({ to, label, icon: Icon }: Destination) {
  return (
    <NavLink
      to={to}
      end={to === '/'}
      className={({ isActive }) =>
        `flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium ${
          isActive ? 'bg-accent text-on-accent' : 'text-text-muted hover:bg-background'
        }`
      }
    >
      <Icon aria-hidden className="size-5" />
      {label}
    </NavLink>
  )
}

function MoreMenu() {
  const [open, setOpen] = useState(false)
  const container = useRef<HTMLDivElement>(null)
  const { pathname } = useLocation()

  useEffect(() => setOpen(false), [pathname])
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false)
    const onPress = (event: PointerEvent) =>
      !container.current?.contains(event.target as Node) && setOpen(false)
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPress)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPress)
    }
  }, [open])

  return (
    <div ref={container} className="relative lg:hidden">
      <button
        type="button"
        aria-label="Menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex size-11 items-center justify-center rounded-lg"
      >
        <Menu aria-hidden className="size-5" />
      </button>
      {open && (
        <nav
          aria-label="More"
          className="absolute right-0 top-full z-20 mt-1 w-48 rounded-lg border border-border bg-surface p-1"
        >
          {MORE.map((destination) => (
            <SideLink key={destination.to} {...destination} />
          ))}
        </nav>
      )}
    </div>
  )
}

export function AppShell() {
  const { pathname } = useLocation()
  // Guided setup is part of the profile.
  const first = `/${pathname.split('/')[1]}`.replace('/onboarding', '/profile')
  const title = ALL.find((destination) => destination.to === first)?.label ?? 'Not found'

  useEffect(() => {
    document.title = `${title} · Master's Portal`
    window.scrollTo(0, 0)
  }, [title])

  return (
    <div className="min-h-dvh lg:pl-60">
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col gap-4 border-r border-border bg-surface p-3 lg:flex">
        <p className="px-3 pt-2 text-base font-semibold">Master's Portal</p>
        <nav aria-label="Main" className="flex flex-col gap-1">
          {ALL.map((destination) => (
            <SideLink key={destination.to} {...destination} />
          ))}
        </nav>
      </aside>

      <header className="sticky top-0 z-10 border-b border-border bg-surface pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex min-h-14 max-w-5xl items-center gap-2 px-[max(1rem,env(safe-area-inset-left))]">
          <h1 className="min-w-0 flex-1 truncate text-base font-semibold min-[360px]:text-xl">{title}</h1>
          <CountryToggle />
          <MoreMenu />
        </div>
      </header>

      {/* Bottom padding keeps content clear of the phone tab bar. */}
      <main className="mx-auto max-w-5xl px-4 pt-4 pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pb-8">
        <InstallHint />
        <Outlet />
      </main>

      <nav
        aria-label="Tabs"
        className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-5 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        {MAIN.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 text-xs max-[359px]:tracking-tighter ${
                isActive ? 'font-semibold text-accent' : 'text-text-muted'
              }`
            }
          >
            <Icon aria-hidden className="size-5" />
            <span className="max-w-full truncate">{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
