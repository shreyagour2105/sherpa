import { Link } from 'react-router-dom'
import { AppShell } from '../components/AppShell'
import { courseProgress } from '../features/catalogue/courseProgress'
import { COURSES } from '../features/catalogue/courses'
import { useActivity } from '../features/learning/activity'
import { useItemDone } from '../features/learning/useItemDone'
import { skillBadgeStatus } from '../features/learning/skillBadge'

export function MyLearningPage() {
  const events = useActivity()
  const done = useItemDone()
  const rows = COURSES.filter((c) => c.status === 'available').map((c) => ({ course: c, progress: courseProgress(c), skill: skillBadgeStatus(c, done) }))
  const inProgress = rows.filter((r) => r.progress.started && !r.skill.earned)
  const completed = rows.filter((r) => r.skill.earned)
  const recent = [...events].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 8)
  return (
    <AppShell title="My Learning">
      <h1 className="font-serif text-4xl tracking-tight">My Learning</h1>
      <h2 className="mt-8 text-sm font-semibold uppercase tracking-wider text-[var(--ink)]/70">In progress</h2>
      {inProgress.length === 0 ? (
        <p className="mt-3 rounded-lg border border-dashed border-[var(--ink)]/20 p-6 text-sm text-[var(--ink)]/75">
          You haven’t started a course yet. <Link to="/courses" className="font-medium text-[var(--accent-strong)] underline">Browse the catalogue</Link>.
        </p>
      ) : (
        <ul className="mt-3 grid gap-3 md:grid-cols-2">
          {inProgress.map(({ course, progress, skill }) => (
            <li key={course.id} className="rounded-lg border border-[var(--ink)]/15 bg-[var(--surface)] p-4">
              <h3 className="font-medium">{course.title}</h3>
              <p className="mt-1 text-sm text-[var(--ink)]/75">{skill.done} of {skill.total} required activities done</p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--ink)]/10"><div className="h-full bg-[var(--accent)]" style={{ width: `${skill.total ? (skill.done / skill.total) * 100 : 0}%` }} /></div>
              <div className="mt-3 flex gap-3 text-sm">
                {progress.nextLessonId && skill.lessonsLeft > 0 && <Link to={`/learn/${progress.nextLessonId}`} className="rounded-md bg-[var(--ink)] px-3 py-1.5 font-medium text-[var(--paper)] hover:bg-[var(--ink-hover)]">Resume learning</Link>}
                <Link to={`/courses/${course.id}`} className="rounded-md border border-[var(--ink)]/20 px-3 py-1.5 font-medium hover:bg-[var(--paper)]">Course overview</Link>
              </div>
            </li>
          ))}
        </ul>
      )}
      <h2 className="mt-8 text-sm font-semibold uppercase tracking-wider text-[var(--ink)]/70">Completed</h2>
      {completed.length === 0 ? <p className="mt-3 text-sm text-[var(--ink)]/75">No course completed yet. A course counts once every lesson, its challenge lab and its final project are done.</p> : (
        <ul className="mt-3 space-y-2">{completed.map(({ course }) => <li key={course.id}><Link to={`/courses/${course.id}`} className="font-medium text-[var(--accent-strong)] hover:underline">{course.title}</Link> · skill badge earned</li>)}</ul>
      )}
      <h2 className="mt-8 text-sm font-semibold uppercase tracking-wider text-[var(--ink)]/70">Recent activity</h2>
      {recent.length === 0 ? <p className="mt-3 text-sm text-[var(--ink)]/75">Nothing yet.</p> : (
        <ul className="mt-3 divide-y divide-[var(--ink)]/10 rounded-lg border border-[var(--ink)]/12 bg-[var(--surface)]">
          {recent.map((e) => <li key={`${e.refId}-${e.at}`} className="flex justify-between gap-3 px-4 py-2.5 text-sm"><span>{e.title}</span><span className="shrink-0 text-[var(--ink)]/70">{new Date(e.at).toLocaleDateString()}</span></li>)}
        </ul>
      )}
    </AppShell>
  )
}
