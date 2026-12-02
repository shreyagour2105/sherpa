import { useState } from 'react'
import type { Lesson } from '@sherpa/shared'
import { Link } from 'react-router-dom'
import { loadLessonProgress } from '../../engine/progressStorage'
import { courseProgress } from '../catalogue/courseProgress'
import type { Course } from '../catalogue/courses'
import { findLesson } from '../lessons/lessonRegistry'

interface LessonRailProps {
  course: Course | undefined
  lesson: Lesson
  stepIndex: number
  completedStepIds: string[]
  status: 'in_progress' | 'completed'
}

export function LessonRail({ course, lesson, stepIndex, completedStepIds, status }: LessonRailProps) {
  const done = status === 'completed' ? lesson.steps.length : completedStepIds.length
  const pct = Math.round((done / lesson.steps.length) * 100)

  const [expandedModules, setExpandedModules] = useState<Record<string, boolean>>({})
  const activeModuleId =
    course?.curriculum?.find((mod) => mod.items.some((item) => item.lessonId === lesson.id))?.id ??
    course?.curriculum?.[0]?.id

  const progress = course ? courseProgress(course) : null
  const coursePct =
    progress && progress.totalLessons > 0
      ? Math.round((progress.completedLessons / progress.totalLessons) * 100)
      : 0
  const currentCourseIndex = course ? course.lessonIds.indexOf(lesson.id) : -1
  const prevLessonId = course && currentCourseIndex > 0 ? course.lessonIds[currentCourseIndex - 1] : null
  const nextLessonId =
    course && currentCourseIndex >= 0 && currentCourseIndex < course.lessonIds.length - 1
      ? course.lessonIds[currentCourseIndex + 1]
      : null

  return (
    <nav aria-label="Lesson progress" className="flex w-60 shrink-0 flex-col overflow-y-auto border-r border-[var(--ink)]/10 bg-[var(--surface)]">
      {course && course.curriculum && course.curriculum.length > 0 ? (
        <div className="border-b border-[var(--ink)]/10 px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <Link to={`/courses/${course.id}`} className="truncate text-[11px] font-medium uppercase tracking-wider text-[var(--ink)]/75 hover:text-[var(--accent)]">
              {course.title}
            </Link>
            {progress && (
              <span
                className="shrink-0 text-[11px] font-medium text-[var(--accent)]"
                title={`${progress.completedLessons} of ${progress.totalLessons} interactive lessons completed`}
              >
                {coursePct}%
              </span>
            )}
          </div>
          <div className="mt-2 space-y-1.5">
            {course.curriculum.map((mod) => {
              const isExpanded = expandedModules[mod.id] ?? mod.id === activeModuleId
              return (
                <div key={mod.id} className="rounded border border-[var(--ink)]/10 bg-[var(--paper)]/40">
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() => setExpandedModules((prev) => ({ ...prev, [mod.id]: !isExpanded }))}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 px-2.5 py-1.5 text-left text-[11px] font-semibold text-[var(--ink)] hover:bg-[var(--paper)]"
                  >
                    <span className="truncate">{mod.title}</span>
                    <span aria-hidden="true" className="shrink-0 text-[10px] text-[var(--ink)]/60">
                      {isExpanded ? '▾' : '▸'}
                    </span>
                  </button>
                  {isExpanded && (
                    <ol className="space-y-0.5 border-t border-[var(--ink)]/10 bg-[var(--surface)] p-1">
                      {mod.items.map((item) => {
                        if (item.status === 'available' && item.lessonId) {
                          const current = item.lessonId === lesson.id
                          const completed = loadLessonProgress(item.lessonId)?.status === 'completed'
                          return (
                            <li key={item.id}>
                              <Link
                                to={`/learn/${item.lessonId}`}
                                aria-current={current ? 'page' : undefined}
                                className={[
                                  'flex items-center gap-2 rounded px-2 py-1.5 text-xs',
                                  current ? 'bg-[var(--paper)] font-semibold text-[var(--ink)]' : 'text-[var(--ink)]/80 hover:bg-[var(--paper)]',
                                ].join(' ')}
                              >
                                <span className="w-3.5 shrink-0 text-center text-[var(--accent)]">{completed ? '✓' : '·'}</span>
                                <span className="truncate">{item.title}</span>
                                {completed && <span className="sr-only">(completed)</span>}
                              </Link>
                            </li>
                          )
                        }
                        return (
                          <li key={item.id} className="flex items-center justify-between gap-1.5 px-2 py-1 text-[11px] text-[var(--ink)]/75">
                            <span className="truncate">{item.title}</span>
                            <span className="shrink-0 rounded bg-[var(--paper)] px-1 py-0.5 text-[9px] font-medium uppercase tracking-wide text-[var(--ink)]/80">
                              Upcoming
                            </span>
                          </li>
                        )
                      })}
                    </ol>
                  )}
                </div>
              )
            })}
          </div>
          {(prevLessonId || nextLessonId) && (
            <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[var(--ink)]/10 pt-2 text-[11px]">
              {prevLessonId ? (
                <Link to={`/learn/${prevLessonId}`} className="font-medium text-[var(--ink)]/80 hover:text-[var(--accent)]">
                  ← Previous
                </Link>
              ) : (
                <span aria-disabled="true" className="text-[var(--ink)]/65">← Previous</span>
              )}
              {nextLessonId ? (
                <Link to={`/learn/${nextLessonId}`} className="font-medium text-[var(--accent)] hover:underline">
                  Next →
                </Link>
              ) : (
                <span aria-disabled="true" className="text-[var(--ink)]/65">Next →</span>
              )}
            </div>
          )}
        </div>
      ) : (
        course &&
        course.lessonIds.length > 1 && (
          <div className="border-b border-[var(--ink)]/10 px-4 py-3">
            <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--ink)]/75">{course.title}</p>
            <ol className="mt-2 space-y-0.5">
              {course.lessonIds.map((id, i) => {
                const l = findLesson(id)
                if (l.kind === 'missing') return null
                const current = id === lesson.id
                const completed = loadLessonProgress(id)?.status === 'completed'
                return (
                  <li key={id}>
                    <Link
                      to={`/learn/${id}`}
                      aria-current={current ? 'page' : undefined}
                      className={[
                        'flex items-center gap-2 rounded px-2 py-1.5 text-xs',
                        current ? 'bg-[var(--paper)] font-semibold text-[var(--ink)]' : 'text-[var(--ink)]/80 hover:bg-[var(--paper)]',
                      ].join(' ')}
                    >
                      <span className="w-4 text-[var(--accent)]">{completed ? '✓' : `${i + 1}.`}</span>
                      <span className="truncate">{l.lesson.title}</span>
                      {completed && <span className="sr-only">(completed)</span>}
                    </Link>
                  </li>
                )
              })}
            </ol>
          </div>
        )
      )}

      <div className="px-4 py-3">
        <div className="flex items-center justify-between text-[11px] text-[var(--ink)]/70">
          <span className="font-medium uppercase tracking-wider">Steps</span>
          <span>
            {done}/{lesson.steps.length}
          </span>
        </div>
        <div
          className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--paper)]"
          role="progressbar"
          aria-label="Lesson progress"
          aria-valuemin={0}
          aria-valuemax={lesson.steps.length}
          aria-valuenow={done}
          aria-valuetext={`${done} of ${lesson.steps.length} steps complete`}
        >
          <div className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-300" style={{ width: `${pct}%` }} />
        </div>
        <ol className="mt-3 space-y-1">
          {lesson.steps.map((step, i) => {
            const isDone = status === 'completed' || completedStepIds.includes(step.id)
            const isCurrent = status === 'in_progress' && i === stepIndex
            return (
              <li
                key={step.id}
                aria-current={isCurrent ? 'step' : undefined}
                className={[
                  'flex gap-2 rounded px-2 py-1.5 text-xs leading-snug',
                  isCurrent ? 'bg-[var(--sage)]/50 font-semibold text-[var(--ink)]' : isDone ? 'text-[var(--ink)]/80' : 'text-[var(--ink)]/75',
                ].join(' ')}
              >
                <span
                  aria-hidden="true"
                  className={[
                    'mt-px flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px]',
                    isDone ? 'bg-[var(--accent)] text-[var(--on-accent)]' : isCurrent ? 'border-2 border-[var(--accent)]' : 'border border-[var(--ink)]/30',
                  ].join(' ')}
                >
                  {isDone ? '✓' : ''}
                </span>
                <span>
                  {step.title}
                  <span className="sr-only">{isDone ? ' (done)' : isCurrent ? ' (current step)' : ''}</span>
                </span>
              </li>
            )
          })}
        </ol>
      </div>

      <div className="mt-auto border-t border-[var(--ink)]/10 px-4 py-3 text-[11px] leading-relaxed text-[var(--ink)]/70">
        <p className="font-medium text-[var(--ink)]/80">Source</p>
        {lesson.sources.map((s) => (
          <p key={s.title}>
            {s.url ? (
              <a href={s.url} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-[var(--accent)]">
                {s.title}
              </a>
            ) : (
              s.title
            )}
            {s.licence ? ` · ${s.licence}` : ''}
          </p>
        ))}
      </div>
    </nav>
  )
}
