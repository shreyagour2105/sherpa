import { Link } from 'react-router-dom'
import { courseMinutes, courseProgress } from './courseProgress'
import { STATUS_LABEL, type Course } from './courses'

export function StatusTag({ status }: { status: Course['status'] }) {
  return (
    <span
      className={[
        'shrink-0 rounded px-1.5 py-0.5 text-xs font-medium',
        status === 'available'
          ? 'bg-[#CEDCC5] text-[#252923]'
          : status === 'in_development'
            ? 'border border-[#56764B]/40 text-[#3f5a37]'
            : 'border border-[#252923]/15 text-[#252923]/70',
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
        playable ? 'border-[#252923]/20 bg-white' : 'border-[#252923]/10 bg-[#FAF9F5] hover:border-[#252923]/25',
      ].join(' ')}
      data-course={course.id}
      data-status={course.status}
    >
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="text-[#252923]/70">
          {course.category} · {course.difficulty}
        </span>
        <StatusTag status={course.status} />
      </div>
      <h2 className="mt-3 font-serif text-xl leading-snug text-[#252923]">
        <Link to={`/courses/${course.id}`} className="after:absolute after:inset-0 hover:text-[#56764B] focus-visible:outline-none">
          {course.title}
        </Link>
      </h2>
      <p className="mt-2 flex-1 text-sm leading-relaxed text-[#252923]/75">{course.description}</p>
      <div className="mt-5 flex items-center justify-between gap-3 text-sm">
        {playable && progress?.nextLessonId ? (
          <Link
            to={`/learn/${progress.nextLessonId}`}
            className="relative z-10 rounded-md bg-[#252923] px-3.5 py-2 font-medium text-[#F4F2EC] hover:bg-[#3a3f37] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#56764B]"
          >
            {progress.completedLessons === progress.totalLessons ? 'Practice again' : progress.started ? 'Continue' : 'Start learning'}
          </Link>
        ) : (
          <span className="font-medium text-[#3f5a37]">View syllabus →</span>
        )}
        {meta && <span className="text-xs text-[#252923]/70">{meta}</span>}
      </div>
    </article>
  )
}
