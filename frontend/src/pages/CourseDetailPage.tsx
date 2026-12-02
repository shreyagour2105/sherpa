import { useEffect, useState } from 'react'
import type { Course } from '../features/catalogue/courses'
import { Link, useLocation, useParams } from 'react-router-dom'
import { AppShell } from '../components/AppShell'
import { StatusTag } from '../features/catalogue/CourseCard'
import { ArduinoLab } from '../features/arduino/ArduinoLab'
import { courseMinutes, courseProgress } from '../features/catalogue/courseProgress'
import { findCourse } from '../features/catalogue/courses'
import { QuizPanel } from '../features/quiz/QuizPanel'
import { getQuizForCourse } from '../features/quiz/quizLoader'
import { recordActivity } from '../features/learning/activity'
import { CourseActivityCards } from '../features/learning/CourseActivityCards'
import { CourseContents } from '../features/learning/CourseContents.tsx'
import { skillBadgeStatus } from '../features/learning/skillBadge'
import { useItemDone } from '../features/learning/useItemDone'

/** Duration, difficulty and real progress, with a single Resume Learning action. */
function OverviewStats({ course, minutes }: { course: Course; minutes: number | null }) {
  const isDone = useItemDone()
  const skill = skillBadgeStatus(course, isDone)
  const progress = courseProgress(course)
  const pct = skill.total ? Math.round((skill.done / skill.total) * 100) : 0
  return (
    <div className="mt-6 max-w-2xl rounded-lg border border-[var(--ink)]/15 bg-[var(--surface)] p-4">
      <dl className="grid grid-cols-3 gap-3 text-sm">
        <div><dt className="text-[var(--ink)]/70">Duration</dt><dd className="font-medium">{minutes ? `About ${minutes} min of lessons` : 'Self-paced'}</dd></div>
        <div><dt className="text-[var(--ink)]/70">Difficulty</dt><dd className="font-medium">{course.difficulty}</dd></div>
        <div><dt className="text-[var(--ink)]/70">Progress</dt><dd className="font-medium">{pct}%</dd></div>
      </dl>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[var(--ink)]/10" role="progressbar" aria-label="Course progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><div className="h-full bg-[var(--accent)]" style={{ width: `${pct}%` }} /></div>
      <p className="mt-2 text-xs text-[var(--ink)]/75">{skill.done} of {skill.total} required activities complete</p>
      {progress.nextLessonId && skill.lessonsLeft > 0 && (
        <Link to={`/learn/${progress.nextLessonId}`} className="mt-3 inline-block rounded-md bg-[var(--ink)] px-4 py-2 text-sm font-medium text-[var(--paper)] hover:bg-[var(--ink-hover)]">{progress.started ? 'Resume learning' : 'Start learning'}</Link>
      )}
    </div>
  )
}

/** The full syllabus, collapsed or expanded by the learner. */
function ContentsDropdown({ course }: { course: Course }) {
  const [open, setOpen] = useState(true)
  return (
    <div className="mt-3">
      <button type="button" aria-expanded={open} aria-controls="contents-panel" onClick={() => setOpen((o) => !o)} className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-[var(--ink)]/20 bg-[var(--surface)] px-3.5 py-2 text-sm font-medium hover:bg-[var(--surface-2)]">
        Contents <span aria-hidden="true">{open ? '▴' : '▾'}</span>
      </button>
      {open && <div id="contents-panel" className="mt-3"><CourseContents course={course} /></div>}
    </div>
  )
}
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
      <AppShell>
        <div className="max-w-2xl py-12">
          <h1 className="font-serif text-4xl tracking-tight">Course not found</h1>
          <p className="mt-3 text-[var(--ink)]/75">That course doesn’t exist. It may have been renamed.</p>
          <Link to="/courses" className="mt-6 inline-block rounded-md bg-[var(--ink)] px-4 py-2.5 font-medium text-[var(--paper)]">
            Back to all courses
          </Link>
        </div>
      </AppShell>
    )
  }

  const playable = course.status === 'available'
  const minutes = courseMinutes(course)
  const quizQuestions = getQuizForCourse(course.id)

  return (
    <AppShell title={course.title}>
      <div>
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

            {playable && <OverviewStats course={course} minutes={minutes} />}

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
              <ContentsDropdown course={course} />
            </section>
            {playable && <CourseActivityCards course={course} />}

            {course.id === 'arduino-basics' && <ArduinoLab />}

            {playable && quizQuestions.length > 0 && (
              <QuizPanel
                questions={quizQuestions}
                courseTitle={course.title}
                onFinished={(score) => recordActivity({ refId: assessmentId(course.id), kind: 'assessment', title: `${course.title} assessment`, courseId: course.id, score })}
              />
            )}
          </div>

          <aside aria-label="Prerequisites and resources" className="space-y-6 lg:pt-10">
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
      </div>
    </AppShell>
  )
}
