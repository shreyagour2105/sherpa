import type { ReactNode } from 'react'

/** Window chrome shared by every practice simulator: title bar plus an honest "practice" note. */
export function SimFrame({ title, note, children, toolbar }: { title: string; note: string; children: ReactNode; toolbar?: ReactNode }) {
  return (
    <section aria-label={title} className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-[#252923]/15 bg-white">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#252923]/10 bg-[#FAF9F5] px-3 py-1.5">
        <div className="flex items-center gap-2">
          <span aria-hidden="true" className="flex gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-[#252923]/15" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#252923]/15" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#252923]/15" />
          </span>
          <span className="text-xs font-semibold">{title}</span>
          <span className="hidden text-[11px] text-[#252923]/75 lg:inline">· {note}</span>
        </div>
        {toolbar}
      </div>
      <div className="flex min-h-0 flex-1">{children}</div>
    </section>
  )
}

export function Panel({ title, children, className = '' }: { title: string; children: ReactNode; className?: string }) {
  return (
    <div className={`flex min-h-0 flex-col ${className}`}>
      <h2 className="shrink-0 border-b border-[#252923]/10 px-3 py-1.5 text-[11px] font-semibold tracking-wide text-[#252923]/75 uppercase">
        {title}
      </h2>
      <div className="min-h-0 flex-1 overflow-auto">{children}</div>
    </div>
  )
}
