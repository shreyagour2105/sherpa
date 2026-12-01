import { useEffect } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { SiteFooter, SiteHeader } from '../components/SiteHeader'
import { StatusTag } from '../features/catalogue/CourseCard'
import { courseMinutes, courseProgress } from '../features/catalogue/courseProgress'
import { findCourse } from '../features/catalogue/courses'
import { QuizPanel } from '../features/quiz/QuizPanel'
import { getQuizForCourse } from '../features/quiz/quizLoader'
import { recordActivity } from '../features/learning/activity'
import { CourseContents } from '../features/learning/CourseContents'
import { assessmentId } from '../features/learning/courseContents'


export function CourseDetailPage() {
  const { courseId } = useParams()
  const course = findCourse(courseId)
  const location = useLocation()
  useEffect(() => {
    const id = location.hash.replace('#', '')
    if (!id) return
    const t = window.setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
    return () => window.clearTimeout(t)
  }, [location.hash])

  if (!course) {
    return (
      <div className="min-h-screen bg-[var(--paper)] text-[var(--ink)]">
        <SiteHeader />
        <main className="mx-auto max-w-2xl px-6 py-20">
          <h1 className="font-serif text-4xl tracking-tight">Course not found</h1>
          <p className="mt-3 text-[var(--ink)]/75">That course doesn’t exist. It may have been renamed.</p>
          <Link to="/courses" className="mt-6 inline-block rounded-md bg-[var(--ink)] px-4 py-2.5 font-medium text-[var(--paper)]">
            Back to all courses
          </Link>
        </main>
        <SiteFooter />
      </div>
    )
  }

  const playable = course.status === 'available'
  const progress = playable ? courseProgress(course) : null
  const minutes = courseMinutes(course)
  const quizQuestions = getQuizForCourse(course.id)

  return (
    <div className="min-h-screen bg-[var(--paper)] text-[var(--ink)]">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-6 pb-20 pt-4">
        <Link to="/courses" className="text-sm text-[var(--accent-strong)] hover:underline">
          ← All courses
        </Link>
        <div className="mt-4 grid gap-10 lg:grid-cols-[1.4fr_1fr]">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-sm text-[var(--ink)]/70">
              <span>
                {course.category} · {course.difficulty}
              </span>
              <StatusTag status={course.status} />
            </div>
            <h1 className="mt-3 font-serif text-4xl tracking-tight sm:text-5xl">{course.title}</h1>
            <p className="mt-4 max-w-2xl text-lg leading-relaxed text-[var(--ink)]/80">{course.description}</p>

            {!playable && (
              <div className="mt-6 max-w-2xl rounded-lg border border-[var(--ink)]/15 bg-[var(--surface)] p-4 text-sm leading-relaxed">
                <p className="font-medium">
                  {course.status === 'in_development' ? 'The interactive simulator is being built.' : 'This course is a syllabus preview.'}
                </p>
                <p className="mt-1 text-[var(--ink)]/75">
                  {course.status === 'in_development'
                    ? 'It will open here only after it passes the team’s acceptance tests. Until then, the resources below cover the same ground.'
                    : 'There are no interactive lessons yet. Use the open resources below, or try the CAD course to see how Sherpa lessons work.'}
                </p>
              </div>
            )}

            <section className="mt-10" aria-labelledby="objectives">
              <h2 id="objectives" className="font-serif text-2xl">
                What you’ll be able to do
              </h2>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {course.objectives.map((o) => (
                  <li key={o} className="flex gap-2 text-[var(--ink)]/85">
                    <span aria-hidden="true" className="text-[var(--accent)]">
                      —
                    </span>
                    {o}
                  </li>
                ))}
              </ul>
            </section>

            <section className="mt-10" aria-labelledby="modules">
              <h2 id="modules" className="font-serif text-2xl">
                {playable ? 'Course contents' : 'Planned modules'}
              </h2>
              <div className="mt-3">
                <CourseContents course={course} />
              </div>
            </section>

            {playable && quizQuestions.length > 0 && (
              <QuizPanel
                questions={quizQuestions}
                courseTitle={course.title}
                onFinished={(score) => recordActivity({ refId: assessmentId(course.id), kind: 'assessment', title: `${course.title} assessment`, courseId: course.id, score })}
              />
            )}
          </div>

          <aside className="space-y-6 lg:pt-10">
            {playable && progress?.nextLessonId && (
              <div className="rounded-lg border border-[var(--ink)]/20 bg-[var(--surface)] p-5">
                <p className="text-sm text-[var(--ink)]/70">
                  {progress.started ? `${progress.completedLessons} of ${progress.totalLessons} lessons completed` : minutes ? `About ${minutes} minutes in total` : ''}
                </p>
                <Link
                  to={`/learn/${progress.nextLessonId}`}
                  className="mt-3 block rounded-md bg-[var(--ink)] px-4 py-2.5 text-center font-medium text-[var(--paper)] hover:bg-[var(--ink-hover)]"
                >
                  {progress.completedLessons === progress.totalLessons ? 'Practice again' : progress.started ? 'Continue learning' : 'Start learning'}
                </Link>
              </div>
            )}
            <section aria-labelledby="prereqs">
              <h2 id="prereqs" className="text-sm font-semibold uppercase tracking-wider text-[var(--ink)]/70">
                Prerequisites
              </h2>
              <ul className="mt-2 space-y-1 text-[var(--ink)]/85">
                {course.prerequisites.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </section>
            <section aria-labelledby="resources">
              <h2 id="resources" className="text-sm font-semibold uppercase tracking-wider text-[var(--ink)]/70">
                Open resources
              </h2>
              {course.resources.length > 0 ? (
                <ul className="mt-2 space-y-2">
                  {course.resources.map((r) => (
                    <li key={r.url}>
                      <a href={r.url} target="_blank" rel="noreferrer" className="font-medium text-[var(--accent-strong)] underline underline-offset-2">
                        {r.title}
                      </a>
                      {r.note && <p className="text-xs text-[var(--ink)]/75">{r.note}</p>}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-[var(--ink)]/70">Resources are still being checked for licence and accuracy.</p>
              )}
            </section>
          </aside>
        </div>
      </main>
      <SiteFooter />
    </div>
  )
}
