import { Link } from 'react-router-dom'
import { AppShell } from '../components/AppShell'
import { courseProgress } from '../features/catalogue/courseProgress'
import { findCourse } from '../features/catalogue/courses'

/** Courses grouped in the order that makes sense to study them. Progress is the sum of real lesson completions. */
const PATHS = [
  { id: 'hardware', title: 'Hardware and design', summary: 'Model parts in 3D, then reason about the logic inside electronics.', courses: ['cad-fundamentals', 'digital-electronics'] },
  { id: 'software', title: 'Software collaboration', summary: 'Track your own work with Git, then work with other people on GitHub.', courses: ['git-fundamentals', 'github-collaboration'] },
  { id: 'computing', title: 'Technical computing', summary: 'Solve engineering problems numerically with matrices and signals.', courses: ['numerical-computing'] },
] as const

export function PathsPage() {
  return (
    <AppShell title="Learning Paths">
      <h1 className="font-serif text-4xl tracking-tight">Learning Paths</h1>
      <p className="mt-2 max-w-2xl text-[var(--ink)]/75">Pick a path and take its courses in order. Courses that are not open yet are marked.</p>
      <div className="mt-8 space-y-8">
        {PATHS.map((path) => {
          const courses = path.courses.map((id) => findCourse(id)).filter((c): c is NonNullable<typeof c> => Boolean(c))
          const playable = courses.filter((c) => c.status === 'available')
          const totals = playable.reduce((a, c) => { const p = courseProgress(c); return { done: a.done + p.completedLessons, all: a.all + p.totalLessons } }, { done: 0, all: 0 })
          const pct = totals.all ? Math.round((totals.done / totals.all) * 100) : 0
          return (
            <section key={path.id} aria-labelledby={`path-${path.id}`} className="rounded-lg border border-[var(--ink)]/15 bg-[var(--surface)] p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 id={`path-${path.id}`} className="font-serif text-2xl">{path.title}</h2>
                <span className="text-sm text-[var(--ink)]/70">{totals.done} of {totals.all} lessons done</span>
              </div>
              <p className="mt-1 text-[var(--ink)]/75">{path.summary}</p>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[var(--ink)]/10" role="progressbar" aria-label={`${path.title} progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
                <div className="h-full bg-[var(--accent)]" style={{ width: `${pct}%` }} />
              </div>
              <ol className="mt-4 space-y-2">
                {courses.map((c, i) => (
                  <li key={c.id} className="flex items-center justify-between gap-3 rounded-md border border-[var(--ink)]/10 px-3 py-2.5">
                    <span><span className="mr-2 text-[var(--ink)]/60">{i + 1}.</span>{c.title}</span>
                    {c.status === 'available' ? (
                      <Link to={`/courses/${c.id}`} className="shrink-0 text-sm font-medium text-[var(--accent-strong)] hover:underline">Open course →</Link>
                    ) : (
                      <Link to={`/courses/${c.id}`} className="shrink-0 text-sm text-[var(--ink)]/70 hover:underline">{c.status === 'in_development' ? 'In development' : 'Upcoming'} · syllabus</Link>
                    )}
                  </li>
                ))}
              </ol>
            </section>
          )
        })}
      </div>
    </AppShell>
  )
}
