import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import type { Course } from '../catalogue/courses'
import { KIND_LABEL, courseContents } from './courseContents'
import { useItemDone } from './useItemDone'

/** "Contents" dropdown in the lesson player: every module and item, with what's done and where you are. */
export function CourseContentsMenu({ course, currentId }: { course: Course; currentId: string }) {
  const [open, setOpen] = useState(false)
  const panelId = useId()
  const ref = useRef<HTMLDivElement>(null)
  const done = useItemDone()
  const modules = courseContents(course)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[var(--ink)]/15 px-2.5 py-1 text-xs font-medium hover:bg-[var(--paper)]"
      >
        Contents
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" className={open ? 'rotate-180' : ''}>
          <path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      </button>
      {open && (
        <div id={panelId} className="absolute right-0 top-full z-50 mt-1 max-h-[70vh] w-[min(92vw,360px)] overflow-auto rounded-lg border border-[var(--ink)]/15 bg-[var(--surface)] p-2 text-sm shadow-xl">
          <p className="px-2 pb-1 pt-1 text-xs font-semibold uppercase tracking-wider text-[var(--ink)]/75">{course.title}</p>
          {modules.map((m) => (
            <div key={m.id} className="mt-2">
              <p className="px-2 text-xs font-semibold text-[var(--ink)]/80">{m.title}</p>
              <ul className="mt-1">
                {m.items.map((it) => {
                  const current = it.id === currentId
                  const isDone = done(it.id)
                  const label = (
                    <>
                      <span aria-hidden="true" className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] ${isDone ? 'bg-[var(--accent)] text-[var(--on-accent)]' : 'border border-[var(--ink)]/30'}`}>
                        {isDone ? '✓' : ''}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{it.title}</span>
                        <span className="block text-[11px] text-[var(--ink)]/75">
                          {KIND_LABEL[it.kind]}
                          {it.status === 'upcoming' ? ' · upcoming' : isDone ? ' · done' : ''}
                        </span>
                      </span>
                    </>
                  )
                  return (
                    <li key={it.id}>
                      {it.href && it.status === 'available' ? (
                        <Link
                          to={it.href}
                          aria-current={current ? 'page' : undefined}
                          onClick={() => setOpen(false)}
                          className={`flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-[var(--paper)] ${current ? 'bg-[var(--sage)]/60 font-medium' : ''}`}
                        >
                          {label}
                        </Link>
                      ) : (
                        <span className="flex items-center gap-2 px-2 py-1.5 text-[var(--ink)]/75">{label}</span>
                      )}
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
