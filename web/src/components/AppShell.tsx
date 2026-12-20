import {
  CalendarDays,
  ClipboardCheck,
  Ellipsis,
  GraduationCap,
  House,
  IdCard,
  MessageSquare,
  ShieldCheck,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  SlidersHorizontal,
  User,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import { Suspense, useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { reviewCount } from '../lib/attention'
import { APP_NAME } from '../lib/config'
import { termName } from '../lib/countries'
import { useAccount } from '../lib/me'
import { useAutoRates } from '../lib/finance'
import { useProfile } from '../lib/profile'
import { supabase } from '../lib/supabase'
import { useSidebar } from '../lib/useSidebar'
import { useWide } from '../lib/useWide'
import { CountryToggle } from './CountryToggle'
import { InstallHint } from './InstallHint'
import { Loading } from './ui'
import { Reminders } from './Reminders'
import { SidebarHandle } from './SidebarHandle'
import { ThemeToggle } from './ThemeToggle'

interface Destination {
  to: string
  label: string
  /** Shorter wording for the phone tabs. */
  short?: string
  icon: LucideIcon
  /** Not highlighted while the path starts with this (a more specific item owns it). */
  exclude?: string
}

const DASHBOARD = { to: '/', label: 'Dashboard', short: 'Home', icon: House }
const PROFILE = {
  to: '/profile',
  label: 'My Profile',
  short: 'Profile',
  icon: User,
  exclude: '/profile/uploads',
}
const UNIVERSITIES = { to: '/universities', label: 'Universities', short: 'Unis', icon: GraduationCap }
const CALENDAR = { to: '/calendar', label: 'Calendar', icon: CalendarDays }
const FINANCE = { to: '/finance', label: 'Finance', short: 'Money', icon: Wallet }

/** Bottom tabs on phones, and the first group in the sidebar. */
const MAIN: Destination[] = [DASHBOARD, PROFILE, UNIVERSITIES, CALENDAR, FINANCE]

/** Records waiting for a look; the uploads page lists them beside their documents. */
const REVIEW: Destination = { to: '/profile/uploads', label: 'Review queue', icon: ClipboardCheck }

/** In the avatar menu on phones; the sidebar lists them under the review queue. */
const MORE: Destination[] = [
  { to: '/visa', label: 'Visa and relocation', icon: IdCard },
  { to: '/copilot', label: 'AI Copilot', icon: MessageSquare },
  { to: '/settings', label: 'Settings', icon: SlidersHorizontal },
]

/** Shown to the administrator only. The server checks the role again. */
const ADMIN: Destination = { to: '/admin', label: 'Admin', icon: ShieldCheck }

const ALL = [...MAIN, ...MORE, ADMIN]

// The search shortcut as the keyboard in use spells it.
const SHORTCUT = /mac|iphone|ipad/i.test(navigator.platform) ? '⌘K' : 'Ctrl K'

/** The sidebar's second group, also the phone menu. */
function useSecondary() {
  const me = useAccount()
  return me.role === 'admin' ? [...MORE, ADMIN] : MORE
}

function SideLink({
  to, label, icon: Icon, exclude, badge, collapsed,
}: Destination & { badge?: number; collapsed?: boolean }) {
  const { pathname } = useLocation()
  return (
    <NavLink
      to={to}
      end={to === '/'}
      title={collapsed ? label : undefined}
      className={({ isActive }) =>
        `relative flex min-h-11 shrink-0 items-center gap-3 rounded-md ${collapsed ? 'justify-center' : 'px-3'} text-compact lg:min-h-9 ${
          isActive && !(exclude && pathname.startsWith(exclude))
            ? 'bg-surface-muted font-semibold text-text'
            : 'font-medium text-sidebar-text hover:bg-surface-muted'
        }`
      }
    >
      <Icon aria-hidden className="size-4 shrink-0" />
      <span className={collapsed ? 'sr-only' : 'min-w-0 flex-1 truncate'}>{label}</span>
      {!!badge && (
        <span
          aria-label={`${badge} waiting`}
          className={`rounded-md bg-warning/15 px-2 text-xs font-semibold tabular-nums text-warning ${collapsed ? 'absolute -top-1 right-0 px-1' : ''}`}
        >
          {badge}
        </span>
      )}
    </NavLink>
  )
}

function Brand({ collapsed, toggle }: { collapsed: boolean; toggle: () => void }) {
  const { preferences } = useAccount()
  const intake = preferences.intake?.[preferences.country]
  const Icon = collapsed ? PanelLeftOpen : PanelLeftClose
  const label = collapsed ? 'Expand sidebar' : 'Collapse sidebar'
  const button = (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-expanded={!collapsed}
      onClick={toggle}
      className="flex size-8 shrink-0 items-center justify-center rounded-md text-text-muted hover:bg-surface-muted hover:text-text"
    >
      <Icon aria-hidden className="size-4" />
    </button>
  )
  if (collapsed) return <div className="flex justify-center pt-1">{button}</div>
  return (
    <div className="flex items-center gap-3 pt-1 pl-3">
      <span
        aria-hidden
        className="flex size-8 shrink-0 items-center justify-center rounded-md bg-text font-serif text-lg font-semibold text-surface"
      >
        {APP_NAME.charAt(0)}
      </span>
      <div className="min-w-0 flex-1 leading-tight">
        <p className="truncate font-serif text-base font-semibold">{APP_NAME}</p>
        <p className="truncate text-xs text-text-muted">
          {intake ? `${termName(intake.term)} ${intake.year}` : 'Intake not set'}
        </p>
      </div>
      {button}
    </div>
  )
}

/** The account: an avatar in the top bar on phones, a card at the foot of the sidebar on desktop. */
function AccountMenu({ card = false, collapsed = false }: { card?: boolean; collapsed?: boolean }) {
  const [open, setOpen] = useState(false)
  const container = useRef<HTMLDivElement>(null)
  const { pathname } = useLocation()
  const me = useAccount()
  const name = me.display_name || me.email.split('@')[0]
  const initials = name.trim().slice(0, 2).toUpperCase()
  const secondary = useSecondary()
  const waiting = reviewCount(useProfile().data)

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
    <div ref={container} className="relative">
      <button
        type="button"
        aria-label={`Menu for ${name}${!card && waiting ? `, ${waiting} to review` : ''}`}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={
          card
            ? `flex w-full items-center gap-3 rounded-md text-left hover:bg-surface-muted ${collapsed ? 'justify-center py-2' : 'p-2'}`
            : 'relative flex size-11 items-center justify-center rounded-full bg-accent font-semibold text-on-accent'
        }
      >
        {card ? (
          <>
            <span
              aria-hidden
              className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent/15 text-xs font-semibold text-accent"
            >
              {initials}
            </span>
            <span className={collapsed ? 'sr-only' : 'min-w-0 leading-tight'}>
              <span className="block truncate text-compact font-medium">{name}</span>
              <span className="block truncate text-xs text-text-muted">{me.email}</span>
            </span>
          </>
        ) : (
          <>
            {initials.charAt(0)}
            {!!waiting && (
              <span aria-hidden className="absolute top-0 right-0 size-3 rounded-full border-2 border-surface bg-warning" />
            )}
          </>
        )}
      </button>
      {open && (
        <div
          className={`absolute z-20 w-56 rounded-lg border border-border bg-surface p-2 shadow-card ${
            card ? 'bottom-full left-0 mb-2' : 'top-full right-0 mt-2'
          }`}
        >
          <div className="flex items-center justify-between gap-2 pl-3">
            <p className="min-w-0 truncate py-2 text-xs text-text-muted">{me.email}</p>
            {!card && <ThemeToggle />}
          </div>
          <nav aria-label="More" className="lg:hidden">
            <SideLink {...REVIEW} badge={waiting} />
            {secondary.map((destination) => (
              <SideLink key={destination.to} {...destination} />
            ))}
          </nav>
          <button
            type="button"
            onClick={() => supabase.auth.signOut({ scope: 'local' })}
            className="flex min-h-11 w-full items-center rounded-md px-3 text-compact font-medium lg:min-h-9"
          >
            Sign out
          </button>
        </div>
      )}
    </div>
  )
}

function SearchBox() {
  const wide = useWide()
  const navigate = useNavigate()
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        input.current?.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const field = event.currentTarget.elements.namedItem('q') as HTMLInputElement
    void navigate(`/search?q=${encodeURIComponent(field.value.trim())}`)
    field.value = ''
    field.blur()
  }

  return (
    <form role="search" onSubmit={submit} className="relative min-w-0 max-w-md flex-1">
      <Search aria-hidden className="absolute top-3.5 left-3 size-4 text-text-muted lg:top-2.5" />
      <input
        ref={input}
        name="q"
        type="search"
        aria-label="Search your records"
        placeholder={wide ? 'Search your records' : 'Search'}
        className="min-h-11 w-full rounded-lg border border-border bg-surface-muted pr-10 pl-9 text-base placeholder:text-text-muted lg:min-h-9 lg:pr-16 lg:text-compact"
      />
      <kbd
        aria-hidden
        className="pointer-events-none absolute top-2.5 right-2.5 hidden rounded border border-border bg-surface px-2 text-xs text-text-muted lg:block"
      >
        {SHORTCUT}
      </kbd>
    </form>
  )
}

/** The sections that do not fit among the phone tabs. */
function MoreTab({ waiting }: { waiting: number }) {
  const [open, setOpen] = useState(false)
  const container = useRef<HTMLDivElement>(null)
  const { pathname } = useLocation()
  const destinations: Destination[] = [REVIEW, ...useSecondary()]
  const here = destinations.some((d) => pathname.startsWith(d.to))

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
    <div ref={container} className="relative min-w-0">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={`flex min-h-12 w-full flex-col items-center justify-center gap-0.5 rounded-lg border text-xs ${
          open || here ? 'border-accent font-semibold text-accent' : 'border-border text-text-muted'
        }`}
      >
        <Ellipsis aria-hidden className="size-4" />
        More
      </button>
      {open && (
        <div className="absolute right-0 bottom-full mb-3 w-56 rounded-lg border border-border bg-surface p-2 shadow-card">
          {destinations.map((d) => (
            <SideLink key={d.to} {...d} badge={d === REVIEW ? waiting : undefined} />
          ))}
        </div>
      )}
    </div>
  )
}

export function AppShell() {
  const { pathname } = useLocation()
  const wide = useWide()
  const profile = useProfile()
  const sidebar = useSidebar()
  const { collapsed } = sidebar
  // Keeps the stored exchange rates current for every page that converts money.
  useAutoRates()
  const secondary = useSecondary()
  const first = `/${pathname.split('/')[1]}`
  // The Copilot is exactly one screen tall: its conversation scrolls, the page does not.
  const fitted = first === '/copilot'
  // The top bar and the page below share their width and side margins, so their edges line up.
  const width =
    fitted || ['/', '/universities', '/calendar', '/finance', '/settings', '/visa', '/profile'].includes(first)
      ? 'w-full lg:px-5'
      : 'mx-auto w-full max-w-6xl lg:px-8'
  const title =
    ALL.find((destination) => destination.to === first)?.label ??
    (first === '/search' ? 'Search' : 'Not found')

  useEffect(() => {
    document.title = `${title} · ${APP_NAME}`
    window.scrollTo(0, 0)
  }, [title])

  return (
    <div
      className={`lg:pl-[var(--sidebar)] ${fitted ? 'flex h-dvh flex-col' : 'min-h-dvh'}`}
      style={{ '--sidebar': `${sidebar.width}px` } as CSSProperties}
    >
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-[var(--sidebar)] flex-col gap-4 border-r border-sidebar-border bg-sidebar p-3 lg:flex">
        <Brand collapsed={collapsed} toggle={sidebar.toggle} />
        <nav aria-label="Main" className="-m-1 flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto p-1">
          {MAIN.map((destination) => (
            <SideLink key={destination.to} {...destination} collapsed={collapsed} />
          ))}
          <hr className="my-2 border-sidebar-border" />
          <SideLink {...REVIEW} badge={reviewCount(profile.data)} collapsed={collapsed} />
          {secondary.map((destination) => (
            <SideLink key={destination.to} {...destination} collapsed={collapsed} />
          ))}
        </nav>
        <div className="border-t border-sidebar-border pt-3">
          <AccountMenu card collapsed={collapsed} />
        </div>
        <SidebarHandle width={sidebar.width} resize={sidebar.resize} reset={sidebar.reset} />
      </aside>

      <header className="sticky top-0 z-10 border-b border-border bg-surface pt-[env(safe-area-inset-top)]">
        <div className={`flex min-h-16 items-center gap-2 px-4 lg:min-h-12 lg:gap-3 ${width}`}>
          <SearchBox />
          <div className="ml-auto flex shrink-0 items-center gap-2 lg:gap-3">
            <CountryToggle />
            {wide && <ThemeToggle />}
            <div className="lg:hidden">
              <AccountMenu />
            </div>
          </div>
        </div>
      </header>

      {/* Bottom padding keeps content clear of the phone tab bar. */}
      <main
        className={
          fitted
            ? 'flex min-h-0 w-full flex-1 flex-col gap-6 overflow-y-auto px-4 pt-6 pb-[calc(4.75rem+env(safe-area-inset-bottom))] lg:px-5 lg:pb-3'
            : `px-4 pt-6 pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-10 ${first === '/profile' ? 'space-y-3' : 'space-y-6'} ${width}`
        }
      >
        <InstallHint />
        <Reminders />
        <Suspense fallback={<Loading />}>
          <Outlet />
        </Suspense>
      </main>

      <nav
        aria-label="Tabs"
        className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-6 gap-1 border-t border-border bg-surface px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:hidden"
      >
        {MAIN.map(({ to, label, short, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `flex min-h-12 min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg border text-xs ${
                isActive ? 'border-accent font-semibold text-accent' : 'border-border text-text-muted'
              }`
            }
          >
            <Icon aria-hidden className="size-4" />
            <span className="max-w-full truncate">{short ?? label}</span>
          </NavLink>
        ))}
        <MoreTab waiting={reviewCount(profile.data)} />
      </nav>
    </div>
  )
}
