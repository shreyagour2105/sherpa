import { Link, useParams } from 'react-router-dom'
import { SiteFooter, SiteHeader } from '../components/SiteHeader'
import { StatusTag } from '../features/catalogue/CourseCard'
import { courseMinutes, courseProgress } from '../features/catalogue/courseProgress'
import { ArduinoLab } from '../features/arduino/ArduinoLab'
import { findCourse } from '../features/catalogue/courses'
import { loadLessonProgress } from '../engine/progressStorage'
import { findLesson } from '../features/lessons/lessonRegistry'
import { QuizPanel } from '../features/quiz/QuizPanel'
import { getQuizForCourse } from '../features/quiz/quizLoader'

export function CourseDetailPage() {
  const { courseId } = useParams()
  const course = findCourse(courseId)

  if (!course) {
    return (
      <div className="min-h-screen bg-[#F4F2EC] text-[#252923]">
        <SiteHeader />
        <main className="mx-auto max-w-2xl px-6 py-20">
          <h1 className="font-serif text-4xl tracking-tight">Course not found</h1>
          <p className="mt-3 text-[#252923]/75">That course doesn’t exist. It may have been renamed.</p>
          <Link to="/courses" className="mt-6 inline-block rounded-md bg-[#252923] px-4 py-2.5 font-medium text-[#F4F2EC]">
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
    <div className="min-h-screen bg-[#F4F2EC] text-[#252923]">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-6 pb-20 pt-4">
        <Link to="/courses" className="text-sm text-[#3f5a37] hover:underline">
          ← All courses
        </Link>
        <div className="mt-4 grid gap-10 lg:grid-cols-[1.4fr_1fr]">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-sm text-[#252923]/70">
              <span>
                {course.category} · {course.difficulty}
              </span>
              <StatusTag status={course.status} />
            </div>
            <h1 className="mt-3 font-serif text-4xl tracking-tight sm:text-5xl">{course.title}</h1>
            <p className="mt-4 max-w-2xl text-lg leading-relaxed text-[#252923]/80">{course.description}</p>

            {!playable && (
              <div className="mt-6 max-w-2xl rounded-lg border border-[#252923]/15 bg-white p-4 text-sm leading-relaxed">
                <p className="font-medium">
                  {course.status === 'in_development' ? 'The interactive simulator is being built.' : 'This course is a syllabus preview.'}
                </p>
                <p className="mt-1 text-[#252923]/75">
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
                  <li key={o} className="flex gap-2 text-[#252923]/85">
                    <span aria-hidden="true" className="text-[#56764B]">
                      —
                    </span>
                    {o}
                  </li>
                ))}
              </ul>
            </section>

            <section className="mt-10" aria-labelledby="modules">
              <h2 id="modules" className="font-serif text-2xl">
                {playable && course.curriculum ? 'Curriculum' : playable ? 'Lessons' : 'Planned modules'}
              </h2>
              {playable && course.curriculum ? (
                <div className="mt-3 space-y-4">
                  {course.curriculum.map((mod) => (
                    <div key={mod.id} className="overflow-hidden rounded-lg border border-[#252923]/15 bg-white">
                      <div className="border-b border-[#252923]/10 bg-[#F4F2EC]/50 px-4 py-3">
                        <h3 className="font-medium text-[#252923]">{mod.title}</h3>
                        <p className="mt-0.5 text-sm text-[#252923]/70">{mod.summary}</p>
                      </div>
                      <ol className="divide-y divide-[#252923]/10">
                        {mod.items.map((item) => {
                          if (item.status === 'available' && item.lessonId) {
                            const found = findLesson(item.lessonId)
                            if (found.kind === 'missing') return null
                            const done = loadLessonProgress(item.lessonId)?.status === 'completed'
                            return (
                              <li key={item.id} className="flex items-center justify-between gap-4 px-4 py-3">
                                <div>
                                  <p className="font-medium">{found.lesson.title}</p>
                                  <p className="text-sm text-[#252923]/70">
                                    {found.lesson.steps.length} steps · about {found.lesson.estimatedDuration} min
                                    {done ? ' · completed' : ''}
                                  </p>
                                </div>
                                <Link
                                  to={`/learn/${item.lessonId}`}
                                  className="shrink-0 rounded-md border border-[#252923]/20 px-3 py-1.5 text-sm font-medium hover:bg-[#F4F2EC]"
                                >
                                  {done ? 'Practice again' : 'Open lesson'}
                                </Link>
                              </li>
                            )
                          }
                          return (
                            <li key={item.id} className="flex items-center justify-between gap-4 px-4 py-3 text-[#252923]/65">
                              <div>
                                <p className="font-medium">{item.title}</p>
                                {item.note && <p className="text-sm text-[#252923]/60">{item.note}</p>}
                              </div>
                              <span className="shrink-0 rounded-full border border-[#252923]/15 bg-[#F4F2EC] px-2.5 py-0.5 text-xs font-medium text-[#252923]/70">
                                Upcoming
                              </span>
                            </li>
                          )
                        })}
                      </ol>
                    </div>
                  ))}
                </div>
              ) : (
                <ol className="mt-3 divide-y divide-[#252923]/10 rounded-lg border border-[#252923]/15 bg-white">
                  {playable
                    ? course.lessonIds.map((id, i) => {
                        const found = findLesson(id)
                        if (found.kind === 'missing') return null
                        const done = loadLessonProgress(id)?.status === 'completed'
                        return (
                          <li key={id} className="flex items-center justify-between gap-4 px-4 py-3">
                            <div>
                              <p className="font-medium">
                                {i + 1}. {found.lesson.title}
                              </p>
                              <p className="text-sm text-[#252923]/70">
                                {found.lesson.steps.length} steps · about {found.lesson.estimatedDuration} min
                                {done ? ' · completed' : ''}
                              </p>
                            </div>
                            <Link
                              to={`/learn/${id}`}
                              className="shrink-0 rounded-md border border-[#252923]/20 px-3 py-1.5 text-sm font-medium hover:bg-[#F4F2EC]"
                            >
                              {done ? 'Practice again' : 'Open lesson'}
                            </Link>
                          </li>
                        )
                      })
                    : course.modules.map((m, i) => (
                        <li key={m.title} className="px-4 py-3">
                          <p className="font-medium">
                            {i + 1}. {m.title}
                          </p>
                          <p className="text-sm text-[#252923]/70">{m.summary}</p>
                        </li>
                      ))}
                </ol>
              )}
            </section>

            {course.id === 'arduino-basics' && <ArduinoLab />}

            {quizQuestions.length > 0 && <QuizPanel questions={quizQuestions} />}
          </div>

          <aside className="space-y-6 lg:pt-10">
            {playable && progress?.nextLessonId && (
              <div className="rounded-lg border border-[#252923]/20 bg-white p-5">
                <p className="text-sm text-[#252923]/70">
                  {progress.started ? `${progress.completedLessons} of ${progress.totalLessons} lessons completed` : minutes ? `About ${minutes} minutes in total` : ''}
                </p>
                <Link
                  to={`/learn/${progress.nextLessonId}`}
                  className="mt-3 block rounded-md bg-[#252923] px-4 py-2.5 text-center font-medium text-[#F4F2EC] hover:bg-[#3a3f37]"
                >
                  {progress.completedLessons === progress.totalLessons ? 'Practice again' : progress.started ? 'Continue learning' : 'Start learning'}
                </Link>
              </div>
            )}
            <section aria-labelledby="prereqs">
              <h2 id="prereqs" className="text-sm font-semibold uppercase tracking-wider text-[#252923]/70">
                Prerequisites
              </h2>
              <ul className="mt-2 space-y-1 text-[#252923]/85">
                {course.prerequisites.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </section>
            <section aria-labelledby="resources">
              <h2 id="resources" className="text-sm font-semibold uppercase tracking-wider text-[#252923]/70">
                Open resources
              </h2>
              {course.resources.length > 0 ? (
                <ul className="mt-2 space-y-2">
                  {course.resources.map((r) => (
                    <li key={r.url}>
                      <a href={r.url} target="_blank" rel="noreferrer" className="font-medium text-[#3f5a37] underline underline-offset-2">
                        {r.title}
                      </a>
                      {r.note && <p className="text-xs text-[#252923]/75">{r.note}</p>}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-[#252923]/70">Resources are still being checked for licence and accuracy.</p>
              )}
            </section>
          </aside>
        </div>
      </main>
      <SiteFooter />
    </div>
  )
}
