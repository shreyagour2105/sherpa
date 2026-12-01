import type { Lesson } from '@sherpa/shared'
import { Link } from 'react-router-dom'
import { loadLessonProgress } from '../../engine/progressStorage'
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

  return (
    <nav aria-label="Lesson progress" className="flex w-60 shrink-0 flex-col overflow-y-auto border-r border-[#252923]/10 bg-white">
      {course && course.lessonIds.length > 1 && (
        <div className="border-b border-[#252923]/10 px-4 py-3">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[#252923]/75">{course.title}</p>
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
                      current ? 'bg-[#F4F2EC] font-semibold text-[#252923]' : 'text-[#252923]/80 hover:bg-[#F4F2EC]',
                    ].join(' ')}
                  >
                    <span className="w-4 text-[#56764B]">{completed ? '✓' : `${i + 1}.`}</span>
                    <span className="truncate">{l.lesson.title}</span>
                    {completed && <span className="sr-only">(completed)</span>}
                  </Link>
                </li>
              )
            })}
          </ol>
        </div>
      )}

      <div className="px-4 py-3">
        <div className="flex items-center justify-between text-[11px] text-[#252923]/70">
          <span className="font-medium uppercase tracking-wider">Steps</span>
          <span>
            {done}/{lesson.steps.length}
          </span>
        </div>
        <div
          className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#F4F2EC]"
          role="progressbar"
          aria-label="Lesson progress"
          aria-valuemin={0}
          aria-valuemax={lesson.steps.length}
          aria-valuenow={done}
          aria-valuetext={`${done} of ${lesson.steps.length} steps complete`}
        >
          <div className="h-full rounded-full bg-[#56764B] transition-[width] duration-300" style={{ width: `${pct}%` }} />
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
                  isCurrent ? 'bg-[#CEDCC5]/50 font-semibold text-[#252923]' : isDone ? 'text-[#252923]/80' : 'text-[#252923]/75',
                ].join(' ')}
              >
                <span
                  aria-hidden="true"
                  className={[
                    'mt-px flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px]',
                    isDone ? 'bg-[#56764B] text-white' : isCurrent ? 'border-2 border-[#56764B]' : 'border border-[#252923]/30',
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

      <div className="mt-auto border-t border-[#252923]/10 px-4 py-3 text-[11px] leading-relaxed text-[#252923]/70">
        <p className="font-medium text-[#252923]/80">Source</p>
        {lesson.sources.map((s) => (
          <p key={s.title}>
            {s.url ? (
              <a href={s.url} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-[#56764B]">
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
