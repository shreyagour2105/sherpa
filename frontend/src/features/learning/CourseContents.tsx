import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { Course } from '../catalogue/courses'
import { KIND_LABEL, courseContents, type ContentKind } from './courseContents'
import { useItemDone } from './useItemDone'

const KIND_STYLE: Record<ContentKind, string> = {
  lesson: 'bg-[var(--paper)] text-[var(--ink)]/80',
  practice: 'bg-[var(--sage)] text-[var(--ink)]',
  lab: 'bg-[var(--warn-bg)] text-[var(--warn-ink)]',
  project: 'bg-[var(--warn-bg)] text-[var(--warn-ink)]',
  assessment: 'bg-[var(--ink)] text-[var(--paper)]',
}

const actionLabel = (kind: ContentKind, done: boolean) => (done ? 'Revisit' : kind === 'lesson' ? 'Open lesson' : kind === 'assessment' ? 'Take assessment' : 'Start')

/** Expandable course contents. The first module with unfinished work starts open. */
export function CourseContents({ course }: { course: Course }) {
  const done = useItemDone()
  const modules = courseContents(course)
  const lessonItems = modules.flatMap((m) => m.items).filter((i) => i.kind === 'lesson' && i.status === 'available')
  const lessonsLeft = lessonItems.filter((i) => !done(i.id)).length
  const firstOpen = modules.find((m) => m.items.some((i) => i.status === 'available' && !done(i.id)))?.id ?? modules[0]?.id
  const [open, setOpen] = useState<Set<string>>(() => new Set(firstOpen ? [firstOpen] : []))
  const allOpen = open.size === modules.length
  const toggle = (id: string) =>
    setOpen((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-[var(--ink)]/70">
          {modules.length} sections · {modules.reduce((n, m) => n + m.items.filter((i) => i.status === 'available').length, 0)} activities
        </p>
        <button type="button" onClick={() => setOpen(allOpen ? new Set() : new Set(modules.map((m) => m.id)))} className="cursor-pointer text-sm font-medium text-[var(--accent-strong)] hover:underline">
          {allOpen ? 'Collapse all' : 'Expand all'}
        </button>
      </div>
      <div className="mt-3 overflow-hidden rounded-xl border border-[var(--ink)]/15 bg-[var(--surface)]">
        {modules.map((m, mi) => {
          const isOpen = open.has(m.id)
          const avail = m.items.filter((i) => i.status === 'available')
          const finished = avail.filter((i) => done(i.id)).length
          const panelId = `contents-${m.id}`
          return (
            <div key={m.id} className={mi > 0 ? 'border-t border-[var(--ink)]/10' : ''}>
              <h3>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => toggle(m.id)}
                  className="flex w-full cursor-pointer items-center justify-between gap-4 px-4 py-3.5 text-left hover:bg-[var(--surface-2)]"
                >
                  <span className="min-w-0">
                    <span className="block font-medium">{m.title}</span>
                    {m.summary && <span className="mt-0.5 block text-sm text-[var(--ink)]/70">{m.summary}</span>}
                  </span>
                  <span className="flex shrink-0 items-center gap-3 text-xs text-[var(--ink)]/70">
                    {avail.length > 0 && (
                      <span>
                        {finished}/{avail.length} done
                      </span>
                    )}
                    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" className={`transition-transform ${isOpen ? 'rotate-180' : ''}`}>
                      <path d="M3 5l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" />
                    </svg>
                  </span>
                </button>
              </h3>
              {isOpen && (
                <ol id={panelId} className="border-t border-[var(--ink)]/8 bg-[var(--surface-2)]/40">
                  {m.items.map((it) => {
                    const isDone = done(it.id)
                    const locked = (it.kind === 'lab' || it.kind === 'project') && lessonsLeft > 0 && !isDone
                    return (
                      <li key={it.id} className="flex items-center justify-between gap-4 px-4 py-3 sm:pl-6">
                        <div className="flex min-w-0 items-start gap-3">
                          <span aria-hidden="true" className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] ${isDone ? 'bg-[var(--accent)] text-[var(--on-accent)]' : 'border border-[var(--ink)]/30'}`}>
                            {isDone ? '✓' : ''}
                          </span>
                          <div className="min-w-0">
                            <p className={`font-medium ${it.status === 'upcoming' ? 'text-[var(--ink)]/75' : ''}`}>{it.title}</p>
                            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--ink)]/70">
                              <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${KIND_STYLE[it.kind]}`}>{KIND_LABEL[it.kind]}</span>
                              {it.minutes ? <span>about {it.minutes} min</span> : null}
                              {it.note && <span>{it.note}</span>}
                              {isDone && <span className="sr-only">completed</span>}
                            </p>
                          </div>
                        </div>
                        {locked ? (
                          <span className="shrink-0 rounded-full border border-[var(--ink)]/15 bg-[var(--paper)] px-2.5 py-0.5 text-xs font-medium text-[var(--ink)]/70" title={`Finish ${lessonsLeft} more lesson${lessonsLeft === 1 ? '' : 's'} to unlock`}>Locked · {lessonsLeft} lesson{lessonsLeft === 1 ? '' : 's'} left</span>
                        ) : it.status === 'available' && it.href ? (
                          <Link to={it.href} className="shrink-0 rounded-md border border-[var(--ink)]/20 px-3 py-1.5 text-sm font-medium hover:bg-[var(--paper)]" aria-label={`${actionLabel(it.kind, isDone)}: ${it.title}`}>
                            {actionLabel(it.kind, isDone)}
                          </Link>
                        ) : (
                          <span className="shrink-0 rounded-full border border-[var(--ink)]/15 bg-[var(--paper)] px-2.5 py-0.5 text-xs font-medium text-[var(--ink)]/70">Upcoming</span>
                        )}
                      </li>
                    )
                  })}
                </ol>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
