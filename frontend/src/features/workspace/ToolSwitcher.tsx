import type { SimulatorId } from '@sherpa/shared'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { COURSES, STATUS_LABEL } from '../catalogue/courses'

/**
 * Switches to another course's first lesson. A small menu rather than a row of
 * pills, because there are a dozen tools. Courses without a working simulator
 * are listed as unavailable, never as links.
 */
export function ToolSwitcher({ current }: { current: SimulatorId }) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const here = COURSES.find((c) => c.simulator === current)

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !root.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', close)
    }
  }, [open])

  return (
    <div ref={root} className="relative hidden md:block">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen((o) => !o)}
        className="flex cursor-pointer items-center gap-1.5 rounded-md border border-[#252923]/15 px-2.5 py-1 text-xs font-medium hover:bg-[#F4F2EC]"
      >
        <span className="text-[#252923]/75">Tool:</span> {here?.shortTitle ?? 'Other'} <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <div className="absolute top-full right-0 z-50 mt-1 w-56 rounded-md border border-[#252923]/15 bg-white p-1 shadow-lg">
          <p className="px-2 pt-1 pb-1.5 text-[11px] text-[#252923]/75">Switch to another course</p>
          <ul>
            {COURSES.map((c) => {
              const first = c.lessonIds[0]
              const active = c.simulator === current
              if (c.status === 'available' && first) {
                return (
                  <li key={c.id}>
                    <Link
                      to={`/learn/${first}`}
                      aria-current={active ? 'true' : undefined}
                      onClick={() => setOpen(false)}
                      className={`flex justify-between rounded px-2 py-1 text-xs hover:bg-[#F4F2EC] ${active ? 'bg-[#CEDCC5]/60 font-semibold' : ''}`}
                    >
                      {c.shortTitle}
                      <span className="text-[#252923]/75">{c.lessonIds.length} lessons</span>
                    </Link>
                  </li>
                )
              }
              return (
                <li key={c.id} className="flex justify-between px-2 py-1 text-xs text-[#252923]/75">
                  {c.shortTitle} <span>{STATUS_LABEL[c.status]}</span>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}
