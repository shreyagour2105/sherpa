import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { Course } from '../catalogue/courses'
import { BadgeMark } from './BadgeMark'
import { allContentItems, KIND_LABEL, type ContentItem } from './courseContents'
import { skillBadgeStatus } from './skillBadge'
import { useItemDone } from './useItemDone'

type View = 'grid' | 'list'

const GROUPS: { id: string; title: string; note?: string; match: (i: ContentItem) => boolean }[] = [
  { id: 'learn', title: 'Lessons, practice and labs', match: (i) => i.kind === 'lesson' || i.kind === 'practice' || i.kind === 'assessment' },
  { id: 'lab', title: 'Required challenge lab', note: 'Independent. No demonstrations, no hints that give the answer.', match: (i) => i.kind === 'lab' },
  { id: 'project', title: 'Final project', note: 'Independent. You decide how to build it; Check My Work tells you which requirements pass.', match: (i) => i.kind === 'project' },
]

function Card({ item, view, locked, done, lessonsLeft }: { item: ContentItem; view: View; locked: boolean; done: boolean; lessonsLeft: number }) {
  const upcoming = item.status !== 'available' || !item.href
  const state = done ? 'Completed' : locked ? `Locked · ${lessonsLeft} lesson${lessonsLeft === 1 ? '' : 's'} left` : upcoming ? 'Upcoming' : 'Not started'
  const action = done ? 'Revisit' : item.kind === 'lesson' ? 'Open lesson' : item.kind === 'assessment' ? 'Take assessment' : 'Start'
  const interactive = !upcoming && !locked
  return (
    <li
      data-activity={item.id}
      data-state={done ? 'completed' : locked ? 'locked' : upcoming ? 'upcoming' : 'open'}
      className={[
        'relative flex rounded-lg border p-4',
        view === 'grid' ? 'flex-col gap-3' : 'flex-row items-center justify-between gap-4',
        interactive ? 'border-[var(--ink)]/20 bg-[var(--surface)] hover:border-[var(--accent)]' : 'border-[var(--ink)]/12 bg-[var(--surface-2)]',
      ].join(' ')}
    >
      <div className="flex min-w-0 items-start gap-3">
        <span aria-hidden="true" className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] ${done ? 'bg-[var(--accent)] text-[var(--on-accent)]' : 'border border-[var(--ink)]/30'}`}>{done ? '✓' : ''}</span>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--ink)]/70">{KIND_LABEL[item.kind]}{item.minutes ? ` · about ${item.minutes} min` : ''}</p>
          <h4 className="mt-0.5 font-medium leading-snug">
            {interactive && item.href ? (
              <Link to={item.href} aria-label={`${action}: ${item.title}`} className="after:absolute after:inset-0 hover:text-[var(--accent-strong)] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-[var(--accent)]">{item.title}</Link>
            ) : (
              <span>{item.title}</span>
            )}
          </h4>
          {item.note && view === 'grid' && <p className="mt-1 text-sm text-[var(--ink)]/75">{item.note}</p>}
        </div>
      </div>
      <span className={`shrink-0 self-start rounded-full border px-2.5 py-0.5 text-xs font-medium ${done ? 'border-[var(--accent)]/40 text-[var(--accent-strong)]' : 'border-[var(--ink)]/15 text-[var(--ink)]/75'}`}>{state}</span>
    </li>
  )
}

/** Course overview activities: grid or list, labs first, then the required challenge lab, final project and skill badge. */
export function CourseActivityCards({ course }: { course: Course }) {
  const [view, setView] = useState<View>('grid')
  const isDone = useItemDone()
  const items = allContentItems(course)
  const skill = skillBadgeStatus(course, isDone)
  const listClass = view === 'grid' ? 'grid gap-3 sm:grid-cols-2 xl:grid-cols-3' : 'flex flex-col gap-2'

  return (
    <section aria-labelledby="activities" className="mt-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="activities" className="font-serif text-2xl">Activities</h2>
        <div role="group" aria-label="Layout" className="inline-flex overflow-hidden rounded-md border border-[var(--ink)]/20 text-sm">
          {(['grid', 'list'] as const).map((v) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={`cursor-pointer px-3 py-1.5 ${view === v ? 'bg-[var(--ink)] text-[var(--paper)]' : 'bg-[var(--surface)] hover:bg-[var(--surface-2)]'}`}>{v === 'grid' ? 'Grid' : 'List'}</button>
          ))}
        </div>
      </div>

      {GROUPS.map((g) => {
        const group = items.filter(g.match)
        if (group.length === 0) return null
        return (
          <div key={g.id} className="mt-6">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-[var(--ink)]/70">{g.title}</h3>
            {g.note && <p className="mt-1 text-sm text-[var(--ink)]/75">{g.note}</p>}
            <ul data-view={view} className={`mt-3 ${listClass}`}>
              {group.map((item) => (
                <Card key={item.id} item={item} view={view} done={isDone(item.id)} locked={(item.kind === 'lab' || item.kind === 'project') && skill.lessonsLeft > 0 && !isDone(item.id)} lessonsLeft={skill.lessonsLeft} />
              ))}
            </ul>
          </div>
        )
      })}

      <div className="mt-6">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-[var(--ink)]/70">Skill badge</h3>
        <div data-testid="skill-badge-card" data-state={skill.earned ? 'earned' : 'locked'} className={`mt-3 flex items-center gap-4 rounded-lg border p-4 ${skill.earned ? 'border-[var(--accent)]/50 bg-[var(--surface)]' : 'border-[var(--ink)]/12 bg-[var(--surface-2)]'}`}>
          <BadgeMark category="Skill" earned={skill.earned} size={52} />
          <div>
            <h4 className="font-medium">{course.title} skill badge</h4>
            <p className="mt-0.5 text-sm text-[var(--ink)]/75">
              {skill.earned ? 'Earned. Every lesson, the challenge lab and the final project are complete.' : `Locked · ${skill.done} of ${skill.total} required activities complete. Finish every lesson, the challenge lab and the final project.`}
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}
