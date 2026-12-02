import { useId } from 'react'

/** Shared controls for practice sets: a 0/1 picker, result notes and section frames. */

export function BitPicker({ value, onChange, label, disabled }: { value: 0 | 1 | null; onChange: (v: 0 | 1) => void; label: string; disabled?: boolean }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex overflow-hidden rounded-md border border-[var(--ink)]/25">
      {([0, 1] as const).map((v) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={value === v}
          disabled={disabled}
          onClick={() => onChange(v)}
          className={[
            'h-8 w-9 cursor-pointer font-mono text-sm font-semibold focus-visible:relative focus-visible:outline-2 focus-visible:outline-[var(--accent)] disabled:cursor-default',
            value === v ? 'bg-[var(--ink)] text-[var(--paper)]' : 'bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--paper)]',
          ].join(' ')}
        >
          {v}
        </button>
      ))}
    </div>
  )
}

export function Verdict({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <p role="status" className={`mt-2 rounded-md border px-3 py-2 text-sm ${ok ? 'border-[var(--accent)]/40 bg-[var(--sage)]/50' : 'border-[#b4532a]/40 bg-[#b4532a]/10'}`}>
      <span className="font-semibold">{ok ? 'Correct. ' : 'Not yet. '}</span>
      {children}
    </p>
  )
}

export function PracticeSection({
  id,
  eyebrow,
  title,
  intro,
  done,
  children,
}: {
  id: string
  eyebrow: string
  title: string
  intro: React.ReactNode
  done: boolean
  children: React.ReactNode
}) {
  const headingId = useId()
  return (
    <section id={id} aria-labelledby={headingId} className="scroll-mt-6 rounded-2xl border border-[var(--ink)]/12 bg-[var(--surface)] p-5 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-strong)]">{eyebrow}</p>
          <h2 id={headingId} className="mt-1 font-serif text-2xl tracking-tight sm:text-3xl">
            {title}
          </h2>
        </div>
        {done && <span className="rounded-full bg-[var(--sage)] px-3 py-1 text-xs font-semibold text-[var(--ink)]">Completed</span>}
      </div>
      <div className="mt-3 max-w-3xl leading-relaxed text-[var(--ink)]/85">{intro}</div>
      <div className="mt-6">{children}</div>
    </section>
  )
}

export function ProgressiveHints({ hints, used, onMore }: { hints: readonly string[]; used: number; onMore: () => void }) {
  return (
    <div className="mt-4">
      {hints.slice(0, used).map((h, i) => (
        <p key={i} className="mt-2 rounded-md bg-[var(--paper)] px-3 py-2 text-sm">
          <span className="font-semibold">Hint {i + 1}:</span> {h}
        </p>
      ))}
      {used < hints.length && (
        <button type="button" onClick={onMore} className="mt-2 cursor-pointer text-sm font-medium text-[var(--accent-strong)] underline underline-offset-2">
          {used === 0 ? 'Need a hint?' : used === hints.length - 1 ? 'Show the answer' : 'Another hint'}
        </button>
      )}
    </div>
  )
}

export const btnPrimary =
  'cursor-pointer rounded-md bg-[var(--ink)] px-4 py-2 text-sm font-medium text-[var(--paper)] hover:bg-[var(--ink-hover)] disabled:cursor-not-allowed disabled:opacity-50'
export const btnSecondary = 'cursor-pointer rounded-md border border-[var(--ink)]/20 px-4 py-2 text-sm font-medium hover:bg-[var(--paper)]'
