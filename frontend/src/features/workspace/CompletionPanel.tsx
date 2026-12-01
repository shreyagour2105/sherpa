import type { Lesson } from '@sherpa/shared'
import { Link } from 'react-router-dom'
import { Ecto } from '../ecto/Ecto'

interface CompletionPanelProps {
  lesson: Lesson
  summary: string
  nextLesson: { id: string; title: string } | null
  courseHref: string | null
  onPracticeAgain: () => void
  /** Replaces the default line under the summary. */
  note?: string
}

export function CompletionPanel({ lesson, summary, nextLesson, courseHref, onPracticeAgain, note }: CompletionPanelProps) {
  return (
    <section aria-label="Lesson complete" className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-[#252923]/10 bg-white py-4 pl-4 pr-4 md:pr-44">
      <Ecto size={56} mood="success" />
      <div className="min-w-[16rem] flex-1">
        <p className="text-[11px] font-medium uppercase tracking-wider text-[#56764B]">
          {lesson.steps.length} of {lesson.steps.length} steps · done
        </p>
        <p className="mt-0.5 font-serif text-xl leading-snug text-[#252923]">{summary}</p>
        <p className="mt-1 text-xs text-[#252923]/75">{note ?? 'You can keep exploring the practice tool. Your progress is saved in this browser.'}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onPracticeAgain}
          className="cursor-pointer rounded-md border border-[#252923]/20 px-3.5 py-2 text-sm font-medium hover:bg-[#F4F2EC]"
        >
          Practice again
        </button>
        {courseHref && (
          <Link to={courseHref} className="rounded-md border border-[#252923]/20 px-3.5 py-2 text-sm font-medium hover:bg-[#F4F2EC]">
            Back to course
          </Link>
        )}
        {nextLesson ? (
          <Link
            to={`/learn/${nextLesson.id}`}
            title={`Next: ${nextLesson.title}`}
            className="max-w-[22rem] truncate rounded-md bg-[#252923] px-3.5 py-2 text-sm font-medium text-[#F4F2EC] hover:bg-[#3a3f37]"
          >
            Next: {nextLesson.title}
          </Link>
        ) : (
          <Link to="/courses" className="rounded-md bg-[#252923] px-3.5 py-2 text-sm font-medium text-[#F4F2EC] hover:bg-[#3a3f37]">
            Explore courses
          </Link>
        )}
      </div>
    </section>
  )
}
