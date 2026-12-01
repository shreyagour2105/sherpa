import type { Lesson } from '@sherpa/shared'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Ecto } from '../ecto/Ecto'
import { DAILY_GOAL, streakInfo, useActivity } from '../learning/activity'

interface CompletionPanelProps {
  lesson: Lesson
  summary: string
  note?: string
  nextLesson: { id: string; title: string } | null
  courseHref: string | null
  onPracticeAgain: () => void
}

export function CompletionPanel({
  lesson,
  summary,
  note = 'Orbit the viewport to inspect your work. Your progress is saved in this browser.',
  nextLesson,
  courseHref,
  onPracticeAgain,
}: CompletionPanelProps) {
  return (
    <section aria-label="Lesson complete" className="flex items-center gap-4 border-t border-[var(--ink)]/10 bg-[var(--surface)] py-4 pl-4 pr-4 md:pr-44">
      <Ecto size={56} mood="success" />
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--accent)]">
          {lesson.steps.length} of {lesson.steps.length} steps · done
        </p>
        <p className="mt-0.5 font-serif text-xl text-[var(--ink)]">{summary}</p>
        <p className="mt-1 text-xs text-[var(--ink)]/70">{note}</p>
        <RewardLine refId={lesson.id} />
      </div>
      <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          onClick={onPracticeAgain}
          className="cursor-pointer rounded-md border border-[var(--ink)]/20 px-3.5 py-2 text-sm font-medium hover:bg-[var(--paper)]"
        >
          Practice again
        </button>
        {courseHref && (
          <Link to={courseHref} className="rounded-md border border-[var(--ink)]/20 px-3.5 py-2 text-sm font-medium hover:bg-[var(--paper)]">
            Back to course
          </Link>
        )}
        {nextLesson ? (
          <Link
            to={`/learn/${nextLesson.id}`}
            className="rounded-md bg-[var(--ink)] px-3.5 py-2 text-sm font-medium text-[var(--paper)] hover:bg-[var(--ink-hover)]"
          >
            Next: {nextLesson.title}
          </Link>
        ) : (
          <Link to="/courses" className="rounded-md bg-[var(--ink)] px-3.5 py-2 text-sm font-medium text-[var(--paper)] hover:bg-[var(--ink-hover)]">
            Explore courses
          </Link>
        )}
      </div>
    </section>
  )
}

/** What this run earned, read back from the activity log so it always matches My learning. */
function RewardLine({ refId }: { refId: string }) {
  const events = useActivity()
  // Only a completion from this visit (the panel mounts as the run finishes).
  const [since] = useState(() => new Date(Date.now() - 10 * 60_000).toISOString())
  const latest = [...events].reverse().find((e) => e.refId === refId && e.at >= since)
  if (!latest) return null
  const streak = streakInfo(events)
  return (
    <p className="mt-1 text-xs font-medium text-[var(--accent-strong)]">
      {latest.xp > 0 ? `+${latest.xp} XP` : 'Practice run (XP is awarded the first time)'} ·{' '}
      {streak.todayQualifies ? `Daily goal met · ${streak.current}-day streak` : `Today: ${streak.todayCount} of ${DAILY_GOAL} lessons for your streak`} ·{' '}
      <Link to="/dashboard" className="underline underline-offset-2">
        My learning
      </Link>
    </p>
  )
}
