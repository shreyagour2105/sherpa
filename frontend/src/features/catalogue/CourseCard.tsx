import { Link } from 'react-router-dom'
import { loadLessonProgress } from '../../engine/progressStorage'
import { STATUS_LABEL, type Course } from './courses'

function progressLabel(course: Course): string | null {
  if (!course.lessonId) return null
  const progress = loadLessonProgress(course.lessonId)
  if (!progress) return null
  return progress.status === 'completed' ? 'Completed' : `In progress · step ${progress.stepIndex + 1}`
}

export function CourseCard({ course }: { course: Course }) {
  const playable = course.status === 'available' && Boolean(course.href)
  const progress = playable ? progressLabel(course) : null

  return (
    <article
      className={[
        'flex h-full flex-col rounded-lg border p-5',
        playable ? 'border-[#252923]/20 bg-white' : 'border-[#252923]/10 bg-[#F4F2EC]',
      ].join(' ')}
      data-course={course.id}
      data-status={course.status}
    >
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="text-[#252923]/70">
          {course.discipline} · {course.level}
        </span>
        <span
          className={[
            'rounded px-1.5 py-0.5 font-medium',
            course.status === 'available'
              ? 'bg-[#CEDCC5] text-[#252923]'
              : course.status === 'in_development'
                ? 'border border-[#56764B]/40 text-[#3f5a37]'
                : 'text-[#252923]/65',
          ].join(' ')}
        >
          {STATUS_LABEL[course.status]}
        </span>
      </div>
      <h3 className="mt-3 font-serif text-xl leading-snug text-[#252923]">{course.title}</h3>
      <p className="mt-2 flex-1 text-sm leading-relaxed text-[#252923]/75">{course.outcome}</p>
      <div className="mt-5 flex items-center justify-between gap-3 text-sm">
        {playable ? (
          <>
            <Link
              to={course.href!}
              className="rounded-md bg-[#252923] px-3.5 py-2 font-medium text-[#F4F2EC] hover:bg-[#3a3f37] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#56764B]"
            >
              {progress && progress !== 'Completed' ? 'Continue' : progress === 'Completed' ? 'Practice again' : 'Start lesson'}
            </Link>
            <span className="text-xs text-[#252923]/70">{progress ?? (course.minutes ? `${course.minutes} min` : '')}</span>
          </>
        ) : (
          <span className="text-xs text-[#252923]/70">
            {course.status === 'in_development' ? 'Being built now — not playable yet' : 'Not playable yet'}
          </span>
        )}
      </div>
    </article>
  )
}
