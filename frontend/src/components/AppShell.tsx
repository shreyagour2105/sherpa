import { useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../features/auth/AuthContext'
import { Ecto } from '../features/ecto/Ecto'
import { streakInfo, totalXp, useActivity } from '../features/learning/activity'
import { StreakFlame } from '../features/learning/StreakFlame'
import { ThemeToggle } from '../features/theme/ThemeToggle'

const NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: 'M4 13h6V4H4v9zm0 7h6v-5H4v5zm10 0h6V11h-6v9zm0-16v5h6V4h-6z' },
  { to: '/courses', label: 'Catalogue', icon: 'M4 5h16M4 10h16M4 15h10M4 20h10' },
  { to: '/paths', label: 'Learning Paths', icon: 'M5 19c0-6 4-4 7-8s-2-6 3-6M15 5l3 0 0 3' },
  { to: '/my-learning', label: 'My Learning', icon: 'M4 6a2 2 0 012-2h12v14H6a2 2 0 00-2 2V6zM8 8h6' },
  { to: '/badges', label: 'Credentials and Badges', icon: 'M12 3l2.5 5 5.5.8-4 3.9.9 5.5-4.9-2.6-4.9 2.6.9-5.5-4-3.9 5.5-.8z' },
  { to: '/settings', label: 'Settings', icon: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v3M12 19v3M2 12h3M19 12h3' },
] as const

function Icon({ d }: { d: string }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  )
}

function SideNav({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav aria-label="Primary" className="flex flex-col gap-0.5 px-3 py-4">
      {NAV.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.to === '/courses'}
          onClick={onNavigate}
          className={({ isActive }) =>
            [
              'flex items-center gap-3 rounded-md px-3 py-2.5 text-sm',
              isActive ? 'bg-[var(--accent)]/12 font-medium text-[var(--accent-strong)]' : 'text-[var(--ink)]/80 hover:bg-[var(--surface-2)] hover:text-[var(--ink)]',
            ].join(' ')
          }
        >
          <Icon d={item.icon} />
          {item.label}
        </NavLink>
      ))}
    </nav>
  )
}

function ProgressChips() {
  const events = useActivity()
  const streak = streakInfo(events)
  const xp = totalXp(events)
  return (
    <Link to="/dashboard" title="Streak and XP, from lessons you have completed" className="hidden items-center gap-3 rounded-full border border-[var(--ink)]/15 px-3 py-1 text-xs font-medium hover:border-[var(--accent)] sm:inline-flex">
      <span className="inline-flex items-center gap-1">
        <StreakFlame active={streak.todayQualifies} size={14} />
        {streak.current}
        <span className="sr-only"> day streak</span>
      </span>
      <span aria-hidden="true" className="text-[var(--ink)]/30">·</span>
      <span>{xp} XP</span>
    </Link>
  )
}

/** Left navigation, top bar (search, XP, streak, theme, profile) and content area for the learning pages. */
export function AppShell({ children, title }: { children: ReactNode; title?: string }) {
  const { user, isAuthenticated } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [openOn, setOpenOn] = useState<string | null>(null)
  const drawerOpen = openOn === location.pathname
  const [q, setQ] = useState('')

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const term = q.trim()
    navigate(term ? `/courses?q=${encodeURIComponent(term)}` : '/courses')
  }

  return (
    <div className="min-h-screen bg-[var(--paper)] text-[var(--ink)] lg:grid lg:grid-cols-[15.5rem_1fr]">
      <aside aria-label="Sherpa navigation" className="hidden border-r border-[var(--ink)]/10 bg-[var(--surface)] lg:block">
        <div className="sticky top-0 flex h-screen flex-col">
          <Link to="/" className="flex items-center gap-2 px-6 py-5" aria-label="Sherpa home">
            <Ecto size={26} />
            <span className="font-serif text-2xl leading-none tracking-tight">Sherpa</span>
          </Link>
          <SideNav />
          <p className="mt-auto px-6 py-4 text-xs text-[var(--ink)]/65">Free, open technical education.</p>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-[var(--ink)]/10 bg-[var(--paper)]/95 px-4 py-3 backdrop-blur sm:px-6">
          <button
            type="button"
            className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-md border border-[var(--ink)]/15 lg:hidden"
            aria-expanded={drawerOpen}
            aria-controls="app-drawer"
            aria-label={drawerOpen ? 'Close navigation' : 'Open navigation'}
            onClick={() => setOpenOn(drawerOpen ? null : location.pathname)}
          >
            <Icon d={drawerOpen ? 'M6 6l12 12M18 6L6 18' : 'M4 7h16M4 12h16M4 17h16'} />
          </button>
          <Link to="/" className="flex items-center gap-1.5 lg:hidden" aria-label="Sherpa home">
            <Ecto size={22} />
          </Link>
          <form role="search" onSubmit={submit} className="min-w-0 flex-1 sm:max-w-md">
            <label htmlFor="shell-search" className="sr-only">Search the catalogue</label>
            <input
              id="shell-search"
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search courses and skills"
              className="w-full rounded-md border border-[var(--ink)]/20 bg-[var(--surface)] px-3 py-1.5 text-sm outline-none focus-visible:border-[var(--accent)] focus-visible:ring-2 focus-visible:ring-[var(--accent)]/30"
            />
          </form>
          <div className="ml-auto flex items-center gap-2">
            <ProgressChips />
            <ThemeToggle />
            {isAuthenticated && user ? (
              <Link
                to="/account"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[var(--accent)] text-sm font-medium text-white"
                aria-label={`Account: ${user.name ?? user.email ?? 'Signed in'}`}
                title={`Signed in as ${user.name ?? user.email ?? 'Learner'}`}
              >
                {(user.name?.[0] ?? user.email?.[0] ?? 'S').toUpperCase()}
              </Link>
            ) : (
              <Link
                to="/login"
                className="inline-flex h-8 items-center justify-center rounded-md border border-[var(--ink)]/20 px-2.5 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)]"
              >
                Sign in
              </Link>
            )}
          </div>
        </header>

        {drawerOpen && (
          <div id="app-drawer" className="border-b border-[var(--ink)]/10 bg-[var(--surface)] lg:hidden">
            <SideNav onNavigate={() => setOpenOn(null)} />
          </div>
        )}

        <main id="main" className="mx-auto max-w-6xl px-4 pb-20 pt-6 sm:px-6" aria-label={title}>
          {children}
        </main>
      </div>
    </div>
  )
}
