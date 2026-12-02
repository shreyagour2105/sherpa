import { useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { useAuth } from '../features/auth/AuthContext'
import { Ecto } from '../features/ecto/Ecto'
import { streakInfo, totalXp, useActivity } from '../features/learning/activity'
import { StreakFlame } from '../features/learning/StreakFlame'
import { ThemeToggle } from '../features/theme/ThemeToggle'

const navClass = ({ isActive }: { isActive: boolean }) =>
  ['rounded px-2 py-1 hover:text-[var(--accent)]', isActive ? 'text-[var(--accent)] font-medium' : 'text-[var(--ink)]/80'].join(' ')

/** Today's streak and XP, from real completions only. Links to the dashboard. */
function ProgressChip() {
  const events = useActivity()
  if (events.length === 0) return null
  const streak = streakInfo(events)
  const xp = totalXp(events)
  return (
    <Link
      to="/dashboard"
      title="My learning: streak and XP"
      className="hidden items-center gap-2 rounded-full border border-[var(--ink)]/15 px-2.5 py-1 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] sm:inline-flex"
    >
      <StreakFlame active={streak.todayQualifies} size={14} />
      <span>
        {streak.current}
        <span className="sr-only"> day streak,</span>
      </span>
      <span aria-hidden="true" className="text-[var(--ink)]/30">·</span>
      <span>{xp} XP</span>
    </Link>
  )
}

export function SiteHeader() {
  const location = useLocation()
  const { isAuthenticated } = useAuth()
  // The menu belongs to the page it was opened on, so it closes itself after navigation.
  const [openOn, setOpenOn] = useState<string | null>(null)
  const open = openOn === location.pathname
  const setOpen = (next: (o: boolean) => boolean) => setOpenOn(next(open) ? location.pathname : null)
  return (
    <header className="relative mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-5">
      <Link to="/" className="flex items-center gap-2" aria-label="Sherpa home">
        <Ecto size={28} />
        <span className="font-serif text-2xl leading-none tracking-tight text-[var(--ink)]">Sherpa</span>
      </Link>
      <nav aria-label="Main" className="flex items-center gap-1 text-sm sm:gap-3">
        <NavLink to="/courses" className={(st) => `${navClass(st)} hidden whitespace-nowrap sm:inline`}>
          Explore courses
        </NavLink>
        <NavLink to="/dashboard" className={(st) => `${navClass(st)} hidden whitespace-nowrap md:inline`}>
          My learning
        </NavLink>
        <Link to={{ pathname: '/', hash: '#how-it-works' }} className="hidden rounded px-2 py-1 text-[var(--ink)]/80 hover:text-[var(--accent)] lg:inline">
          How it works
        </Link>
        <NavLink to="/about" className={(s) => `${navClass(s)} hidden lg:inline`}>
          About
        </NavLink>
        <ProgressChip />
        <ThemeToggle />
        <Link
          to={isAuthenticated ? '/account' : '/login'}
          className="hidden whitespace-nowrap rounded-md border border-[var(--ink)]/20 px-3 py-2 font-medium text-[var(--ink)] hover:border-[var(--accent)] sm:inline-block"
        >
          {isAuthenticated ? 'Account' : 'Sign in'}
        </Link>
        <Link
          to="/learn/cad-orientation"
          className="hidden whitespace-nowrap rounded-md bg-[var(--ink)] px-3.5 py-2 font-medium text-[var(--paper)] hover:bg-[var(--ink-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] sm:inline-block"
        >
          Start learning
        </Link>
        <button
          type="button"
          className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-md border border-[var(--ink)]/15 md:hidden"
          aria-expanded={open}
          aria-controls="mobile-menu"
          aria-label={open ? 'Close menu' : 'Open menu'}
          onClick={() => setOpen((o) => !o)}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            {open ? <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" /> : <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />}
          </svg>
        </button>
      </nav>
      {open && (
        <div id="mobile-menu" className="absolute inset-x-4 top-full z-40 rounded-lg border border-[var(--ink)]/15 bg-[var(--surface)] p-2 shadow-lg md:hidden">
          {[
            ['/courses', 'Explore courses'],
            ['/dashboard', 'My learning'],
            ['/about', 'About'],
            ['/learn/cad-orientation', 'Start learning'],
          ].map(([to, label]) => (
            <Link key={to} to={to} className="block rounded-md px-3 py-2.5 text-sm font-medium hover:bg-[var(--paper)]">
              {label}
            </Link>
          ))}
        </div>
      )}
    </header>
  )
}

export function SiteFooter() {
  return (
    <footer className="border-t border-[var(--ink)]/10">
      <div className="mx-auto grid max-w-6xl gap-4 px-6 py-8 text-xs leading-relaxed text-[var(--ink)]/70 sm:grid-cols-[1fr_auto]">
        <div className="space-y-1">
          <p>
            <span className="font-serif text-sm text-[var(--ink)]">Sherpa</span> · free interactive technical education, built
            in 24 hours by a three-person team.
          </p>
          <p>Practice simulators are original and not affiliated with Onshape, GitHub or any tool vendor. Every lesson names its sources.</p>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap gap-4 sm:justify-end">
          <Link to="/courses" className="hover:text-[var(--accent)]">
            Courses
          </Link>
          <Link to="/generate" className="hover:text-[var(--accent)]">
            Generate a lesson
          </Link>
          <Link to="/about" className="hover:text-[var(--accent)]">
            About &amp; sources
          </Link>
          <Link to="/admin/observability" className="hover:text-[var(--accent)]">
            Observability
          </Link>
          <Link to="/privacy" className="hover:text-[var(--accent)]">
            Privacy Policy
          </Link>
          <Link to="/terms" className="hover:text-[var(--accent)]">
            Terms of Service
          </Link>
          <a href="https://github.com/uvcederulo-json/sherpa" className="hover:text-[var(--accent)]">
            Source code
          </a>
        </nav>
      </div>
    </footer>
  )
}
