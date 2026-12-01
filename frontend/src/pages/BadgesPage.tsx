import { Link } from 'react-router-dom'
import { AppShell } from '../components/AppShell'
import { useActivity } from '../features/learning/activity'
import { computeBadges, type Badge } from '../features/learning/badges'
import { BadgeMark } from '../features/learning/BadgeMark'

function BadgeCard({ b }: { b: Badge }) {
  return (
    <li className={`flex gap-3 rounded-lg border p-4 ${b.earned ? 'border-[var(--accent)]/40 bg-[var(--surface)]' : 'border-[var(--ink)]/12 bg-[var(--surface-2)]'}`}>
      <BadgeMark category={b.category} earned={b.earned} />
      <div className="min-w-0">
        <p className="text-xs text-[var(--ink)]/70">{b.category}</p>
        <h3 className="font-medium leading-snug">{b.title}</h3>
        <p className="mt-1 text-sm text-[var(--ink)]/75">{b.criteria}</p>
        <p className="mt-2 text-xs text-[var(--ink)]/75">
          {b.earned ? `Earned${b.earnedAt ? ` ${new Date(b.earnedAt).toLocaleDateString()}` : ''}` : b.progress ? `Locked · ${b.progress.done} of ${b.progress.total} done` : 'Locked'}
        </p>
        {b.courseId && !b.earned && (
          <Link to={`/courses/${b.courseId}`} className="mt-2 inline-block text-xs font-medium text-[var(--accent-strong)] hover:underline">Open course →</Link>
        )}
      </div>
    </li>
  )
}

export function BadgesPage() {
  const events = useActivity()
  const badges = computeBadges(events)
  const earned = badges.filter((b) => b.earned)
  const locked = badges.filter((b) => !b.earned)
  return (
    <AppShell title="Credentials and Badges">
      <h1 className="font-serif text-4xl tracking-tight">Credentials and Badges</h1>
      <p className="mt-2 max-w-2xl text-[var(--ink)]/75">Badges are earned only from work you finished here. {earned.length} of {badges.length} earned.</p>
      <h2 className="mt-8 text-sm font-semibold uppercase tracking-wider text-[var(--ink)]/70">Earned</h2>
      {earned.length === 0 ? (
        <p className="mt-3 rounded-lg border border-dashed border-[var(--ink)]/20 p-6 text-sm text-[var(--ink)]/75">Nothing earned yet. Finish a lesson to get your first badge.</p>
      ) : (
        <ul className="mt-3 grid gap-3 md:grid-cols-2">{earned.map((b) => <BadgeCard key={b.id} b={b} />)}</ul>
      )}
      <h2 className="mt-8 text-sm font-semibold uppercase tracking-wider text-[var(--ink)]/70">Still to earn</h2>
      <ul className="mt-3 grid gap-3 md:grid-cols-2">{locked.map((b) => <BadgeCard key={b.id} b={b} />)}</ul>
    </AppShell>
  )
}
