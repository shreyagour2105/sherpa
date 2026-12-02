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

function Panel({ course }: { course: Course }) {
  const reduceMotion = useReducedMotion()
  const media = MEDIA[course.id]
  const shot = SHOT[course.id]
  const minutes = courseMinutes(course)
  return (
    <div className="grid items-center gap-10 lg:grid-cols-[0.9fr_1.1fr]">
      <div>
        <p className="text-sm text-[var(--ink)]/75">
          {course.lessonIds.length} interactive lessons{minutes ? ` · about ${minutes} minutes` : ''} · {course.difficulty}
        </p>
        <h3 className="mt-2 font-serif text-3xl tracking-tight">{course.title}</h3>
        <p className="mt-3 leading-relaxed text-[var(--ink)]/80">{course.description}</p>
        <ul className="mt-5 space-y-1.5 text-[var(--ink)]/85">
          {course.objectives.slice(0, 4).map((o) => (
            <li key={o} className="flex gap-2">
              <span aria-hidden="true" className="text-[var(--accent)]">
                —
              </span>
              {o}
            </li>
          ))}
        </ul>
        <div className="mt-7 flex flex-wrap items-center gap-3">
          <Link
            to={`/learn/${course.lessonIds[0]}`}
            className="rounded-md bg-[var(--ink)] px-4 py-2.5 font-medium text-[var(--paper)] hover:bg-[var(--ink-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
          >
            Start the {course.shortTitle} course
          </Link>
          <Link to={`/courses/${course.id}`} className="rounded-md px-3 py-2.5 font-medium underline-offset-4 hover:underline">
            See all lessons
          </Link>
        </div>
      </div>
      {media ? (
        <figure className="overflow-hidden rounded-xl border border-[var(--ink)]/15 bg-[var(--surface)] shadow-[0_24px_60px_-34px_rgba(37,41,35,0.5)]">
          <video
            key={media.video}
            className="block aspect-[16/10] w-full bg-[var(--paper)] object-cover"
            src={asset(media.video)}
            poster={asset(media.poster)}
            autoPlay={!reduceMotion}
            muted
            loop
            playsInline
            controls={Boolean(reduceMotion)}
            aria-label={media.label}
          />
          <figcaption className="border-t border-[var(--ink)]/10 px-4 py-2.5 text-xs text-[var(--ink)]/75">Recorded from the working lesson.</figcaption>
        </figure>
      ) : shot ? (
        <figure className="overflow-hidden rounded-xl border border-[var(--ink)]/15 bg-[var(--surface)] shadow-[0_24px_60px_-34px_rgba(37,41,35,0.5)]">
          <img
            key={course.id}
            className="block aspect-[16/10] w-full bg-[var(--paper)] object-cover object-top"
            src={asset(`media/sherpa-${course.id}.jpg`)}
            alt={shot}
            loading="lazy"
            width={1280}
            height={800}
          />
          <figcaption className="border-t border-[var(--ink)]/10 px-4 py-2.5 text-xs text-[var(--ink)]/75">Screenshot of the working lesson.</figcaption>
        </figure>
      ) : (
        <ol className="space-y-2 rounded-xl border border-[var(--ink)]/15 bg-[var(--surface)] p-5 text-sm">
          {course.modules.map((m) => (
            <li key={m.title}>
              <span className="font-medium">{m.title}</span> — <span className="text-[var(--ink)]/75">{m.summary}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

/**
 * Every interactive course, one tab each. Driven by the course registry, so a
 * course appears here the moment its simulator and lessons are ready.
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
      <div role="tablist" aria-label="Interactive courses" onKeyDown={onKeyDown} className="inline-flex flex-wrap gap-1 rounded-full border border-[var(--ink)]/15 bg-[var(--paper)] p-1">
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
              'cursor-pointer rounded-full px-4 py-1.5 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]',
              i === active ? 'bg-[var(--ink)] font-medium text-[var(--paper)]' : 'text-[var(--ink)]/80 hover:text-[var(--ink)]',
            ].join(' ')}
          >
            {c.shortTitle}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`${baseId}-panel`} aria-labelledby={`${baseId}-tab-${course.id}`} className="mt-8">
        <Panel course={course} />
      </div>

      {upcoming.length > 0 && (
        <p className="mt-12 border-t border-[var(--ink)]/10 pt-6 text-sm leading-relaxed text-[var(--ink)]/75">
          <span className="font-medium text-[var(--ink)]">Next up: </span>
          {upcoming.slice(0, 6).map((c, i) => (
            <span key={c.id}>
              <Link to={`/courses/${c.id}`} className="underline-offset-4 hover:text-[var(--accent-strong)] hover:underline">
                {c.title}
              </Link>
              {i < Math.min(upcoming.length, 6) - 1 ? ', ' : ''}
            </span>
          ))}
          {upcoming.length > 6 ? ` and ${upcoming.length - 6} more.` : '.'}{' '}
          <Link to="/courses" className="font-medium text-[var(--accent-strong)] underline-offset-4 hover:underline">
            Browse all {COURSES.length} courses →
          </Link>
        </p>
      )}
    </div>
  )
}
