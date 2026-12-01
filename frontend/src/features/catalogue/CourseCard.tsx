import { Link } from 'react-router-dom'
import { courseMinutes, courseProgress } from './courseProgress'
import { STATUS_LABEL, type Course } from './courses'

export function StatusTag({ status }: { status: Course['status'] }) {
  return (
    <span
      className={[
        'shrink-0 rounded px-1.5 py-0.5 text-xs font-medium',
        status === 'available'
          ? 'bg-[var(--sage)] text-[var(--ink)]'
          : status === 'in_development'
            ? 'border border-[var(--accent)]/40 text-[var(--accent-strong)]'
            : 'border border-[var(--ink)]/15 text-[var(--ink)]/70',
      ].join(' ')}
    >
      {STATUS_LABEL[status]}
    </span>
  )
}

export function CourseCard({ course }: { course: Course }) {
  const playable = course.status === 'available'
  const progress = playable ? courseProgress(course) : null
  const minutes = courseMinutes(course)

  let meta: string | null = null
  if (progress && progress.completedLessons === progress.totalLessons) meta = 'Completed'
  else if (progress?.started) meta = `${progress.completedLessons} of ${progress.totalLessons} lessons done`
  else if (minutes) meta = `${course.lessonIds.length} lessons · about ${minutes} min`

  return (
    <article
      className={[
        'relative flex h-full flex-col rounded-lg border p-5 transition-colors',
        playable ? 'border-[var(--ink)]/20 bg-[var(--surface)]' : 'border-[var(--ink)]/10 bg-[var(--surface-2)] hover:border-[var(--ink)]/25',
      ].join(' ')}
      data-course={course.id}
      data-status={course.status}
    >
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="text-[var(--ink)]/70">
          {course.category} · {course.difficulty}
        </span>
        <StatusTag status={course.status} />
      </div>
      <h2 className="mt-3 font-serif text-xl leading-snug text-[var(--ink)]">
        <Link to={`/courses/${course.id}`} className="after:absolute after:inset-0 hover:text-[var(--accent)] focus-visible:outline-none">
          {course.title}
        </Link>
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-[var(--ink)]/75">{course.description}</p>
      {course.objectives.length > 0 && (
        <ul aria-label="Skills you will gain" className="mt-3 flex-1 space-y-1 text-xs text-[var(--ink)]/75">
          {course.objectives.slice(0, 2).map((o) => (
            <li key={o} className="flex gap-1.5">
              <span aria-hidden="true" className="text-[var(--accent)]">—</span>
              {o}
            </li>
          ))}
        </ul>
      )}
      {playable && progress && progress.totalLessons > 0 && (
        <div className="mt-4">
          <div className="h-1.5 overflow-hidden rounded-full bg-[var(--ink)]/10" role="progressbar" aria-label={`${course.title} progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((progress.completedLessons / progress.totalLessons) * 100)}>
            <div className="h-full bg-[var(--accent)]" style={{ width: `${(progress.completedLessons / progress.totalLessons) * 100}%` }} />
          </div>
        </div>
      )}
      <div className="mt-4 flex items-center justify-between gap-3 text-sm">
        <span className="font-medium text-[var(--accent-strong)]">{playable ? (progress?.started ? 'Open course →' : 'View course →') : 'View syllabus →'}</span>
        {meta && <span className="text-xs text-[var(--ink)]/70">{meta}</span>}
      </div>
    </article>
  )
}
