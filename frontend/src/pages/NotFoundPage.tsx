import { Link } from 'react-router-dom'
import { SiteFooter, SiteHeader } from '../components/SiteHeader'
import { Ecto } from '../features/ecto/Ecto'

export function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[var(--paper)] text-[var(--ink)]">
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-start px-6 py-20">
        <Ecto size={64} mood="confused" />
        <h1 className="mt-4 font-serif text-4xl tracking-tight">This page doesn’t exist</h1>
        <p className="mt-3 text-[var(--ink)]/75">The link may be out of date.</p>
        <div className="mt-6 flex gap-3">
          <Link to="/" className="rounded-md bg-[var(--ink)] px-4 py-2.5 font-medium text-[var(--paper)] hover:bg-[var(--ink-hover)]">
            Go home
          </Link>
          <Link to="/courses" className="rounded-md border border-[var(--ink)]/20 px-4 py-2.5 font-medium hover:bg-[var(--surface)]">
            Explore courses
          </Link>
        </div>
      </main>
      <SiteFooter />
    </div>
  )
}
