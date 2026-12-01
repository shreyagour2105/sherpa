import { useReducedMotion } from 'motion/react'
import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import { courseMinutes } from './courseProgress'
import { COURSES, type Course } from './courses'

/** Real recordings of each simulator (scripts/record-*.mjs). Courses without one show their lesson list. */
const MEDIA: Record<string, { video: string; poster: string; label: string }> = {
  'cad-fundamentals': {
    video: 'media/sherpa-cad-lesson.webm',
    poster: 'media/sherpa-cad-lesson.jpg',
    label: 'Recording of the CAD lesson: Ecto highlights Sketch, the learner draws a rectangle and extrudes it into a block.',
  },
  'github-collaboration': {
    video: 'media/sherpa-github-lesson.webm',
    poster: 'media/sherpa-github-lesson.jpg',
    label: 'Recording of the GitHub lesson: the learner reads issue #1, fixes the typo on a branch, opens a pull request that closes it, and merges.',
  },
}

/** Screenshots taken from each working practice simulator (scripts/capture-course-shots.mjs). */
const SHOT: Record<string, string> = {
  'digital-electronics': 'Digital Electronics lesson: a half-adder with switch A on, showing Sum and Carry.',
  'git-fundamentals': 'Git lesson: the learner has initialised a repository and is staging a file in the practice terminal.',
  'numerical-computing': 'Octave lesson: a sine wave plotted from the Command Window, with the workspace beside it.',
  'python-for-engineers': 'Python lesson: lists and built-in functions at the interactive prompt.',
  'c-programming': 'C lesson: gcc reports a missing semicolon on line 5 of hello.c.',
  'arduino-basics': 'Arduino lesson: a blink sketch uploaded to the practice board, LED lit.',
  'pcb-design': 'KiCad lesson: a battery, resistor and LED wired on the schematic.',
  'linux-command-line': 'Linux lesson: grep and a pipe counting errors in a server log.',
  'web-development': 'Web lesson: HTML in the editor and the live preview beside it.',
  'cybersecurity-fundamentals': 'Security lab: a SQL injection attempt shown in the server log.',
  blender: 'Blender lesson: a bevelled cube and a smooth sphere in the 3D viewport.',
}

const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`

function Media({ course }: { course: Course }) {
  const reduceMotion = useReducedMotion()
  const media = MEDIA[course.id]
  const shot = SHOT[course.id]
  const frame = 'overflow-hidden rounded-xl border border-[#252923]/15 bg-white shadow-[0_24px_60px_-34px_rgba(37,41,35,0.5)]'
  if (media) {
    return (
      <figure className={frame}>
        <video
          key={media.video}
          className="block aspect-[16/10] w-full bg-[#F4F2EC] object-cover"
          src={asset(media.video)}
          poster={asset(media.poster)}
          autoPlay={!reduceMotion}
          muted
          loop
          playsInline
          controls={Boolean(reduceMotion)}
          aria-label={media.label}
        />
        <figcaption className="border-t border-[#252923]/10 px-4 py-2.5 text-xs text-[#252923]/75">Recorded from the working lesson.</figcaption>
      </figure>
    )
  }
  if (shot) {
    return (
      <figure className={frame}>
        <img
          key={course.id}
          className="block aspect-[16/10] w-full bg-[#F4F2EC] object-cover object-top"
          src={asset(`media/sherpa-${course.id}.jpg`)}
          alt={shot}
          loading="lazy"
          width={1280}
          height={800}
        />
        <figcaption className="border-t border-[#252923]/10 px-4 py-2.5 text-xs text-[#252923]/75">Screenshot of the working lesson.</figcaption>
      </figure>
    )
  }
  return null
}

function Panel({ course }: { course: Course }) {
  const minutes = courseMinutes(course)
  return (
    <div>
      <Media course={course} />
      <div className="mt-7 grid gap-6 xl:grid-cols-[1fr_0.9fr]">
        <div>
          <p className="text-sm text-[#252923]/75">
            {course.category} · {course.lessonIds.length} interactive lessons{minutes ? ` · about ${minutes} minutes` : ''} · {course.difficulty}
          </p>
          <h3 className="mt-2 font-serif text-3xl tracking-tight">{course.title}</h3>
          <p className="mt-3 leading-relaxed text-[#252923]/80">{course.description}</p>
        </div>
        <div>
          <ul className="space-y-1.5 text-[#252923]/85">
            {course.objectives.slice(0, 4).map((o) => (
              <li key={o} className="flex gap-2">
                <span aria-hidden="true" className="text-[#56764B]">
                  —
                </span>
                {o}
              </li>
            ))}
          </ul>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link
              to={`/learn/${course.lessonIds[0]}`}
              className="rounded-md bg-[#252923] px-4 py-2.5 font-medium text-[#F4F2EC] hover:bg-[#3a3f37] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#56764B]"
            >
              Start the {course.shortTitle} course
            </Link>
            <Link to={`/courses/${course.id}`} className="rounded-md px-3 py-2.5 font-medium underline-offset-4 hover:underline">
              See all lessons
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}

/**
 * Every interactive course, one tab each: a vertical list beside a preview of
 * the selected course. Driven by the course registry, so a course appears here
 * the moment its simulator and lessons are ready.
 */
export function CourseShowcase() {
  const interactive = COURSES.filter((c) => c.status === 'available')
  const upcoming = COURSES.filter((c) => c.status !== 'available')
  const [active, setActive] = useState(0)
  const tabs = useRef<(HTMLButtonElement | null)[]>([])
  const baseId = useId()

  const onKeyDown = (e: KeyboardEvent) => {
    const last = interactive.length - 1
    const fwd = e.key === 'ArrowRight' || e.key === 'ArrowDown'
    const back = e.key === 'ArrowLeft' || e.key === 'ArrowUp'
    const next = fwd ? (active === last ? 0 : active + 1) : back ? (active === 0 ? last : active - 1) : e.key === 'Home' ? 0 : e.key === 'End' ? last : null
    if (next === null) return
    e.preventDefault()
    setActive(next)
    tabs.current[next]?.focus()
  }

  if (interactive.length === 0) return null
  const course = interactive[active]

  return (
    <div>
      <div className="grid gap-8 lg:grid-cols-[14rem_1fr] lg:gap-12">
        <div
          role="tablist"
          aria-label="Interactive courses"
          aria-orientation="vertical"
          onKeyDown={onKeyDown}
          className="-mx-6 flex gap-1 overflow-x-auto px-6 pb-1 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0 lg:pb-0"
        >
          {interactive.map((c, i) => (
            <button
              key={c.id}
              ref={(el) => {
                tabs.current[i] = el
              }}
              type="button"
              role="tab"
              id={`${baseId}-tab-${c.id}`}
              aria-selected={i === active}
              aria-controls={`${baseId}-panel`}
              tabIndex={i === active ? 0 : -1}
              onClick={() => setActive(i)}
              className={[
                'flex shrink-0 cursor-pointer items-baseline justify-between gap-4 rounded-full px-4 py-2 text-left text-sm whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#56764B] lg:rounded-lg',
                i === active ? 'bg-[#252923] font-medium text-[#F4F2EC]' : 'text-[#252923]/80 hover:bg-[#F4F2EC] hover:text-[#252923]',
              ].join(' ')}
            >
              {c.shortTitle}
              <span aria-hidden="true" className={`hidden text-xs lg:inline ${i === active ? 'text-[#F4F2EC]/75' : 'text-[#252923]/75'}`}>
                {c.lessonIds.length}
              </span>
            </button>
          ))}
        </div>

        <div role="tabpanel" id={`${baseId}-panel`} aria-labelledby={`${baseId}-tab-${course.id}`}>
          <Panel course={course} />
        </div>
      </div>

      {upcoming.length > 0 && (
        <p className="mt-12 border-t border-[#252923]/10 pt-6 text-sm leading-relaxed text-[#252923]/75">
          <span className="font-medium text-[#252923]">Next up: </span>
          {upcoming.slice(0, 6).map((c, i) => (
            <span key={c.id}>
              <Link to={`/courses/${c.id}`} className="underline-offset-4 hover:text-[#3f5a37] hover:underline">
                {c.title}
              </Link>
              {i < Math.min(upcoming.length, 6) - 1 ? ', ' : ''}
            </span>
          ))}
          {upcoming.length > 6 ? ` and ${upcoming.length - 6} more.` : '.'}{' '}
          <Link to="/courses" className="font-medium text-[#3f5a37] underline-offset-4 hover:underline">
            Browse all {COURSES.length} courses →
          </Link>
        </p>
      )}
    </div>
  )
}
