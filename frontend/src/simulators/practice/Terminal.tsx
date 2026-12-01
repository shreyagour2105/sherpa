import type { PracticeAction } from '@sherpa/shared'
import { useEffect, useRef, useState } from 'react'
import type { TermState } from './terminal'
import { ring } from './styles'

interface Props {
  term: TermState
  prompt: string
  target: string
  label: string
  onAction: (action: PracticeAction) => void
  highlighted: boolean
  placeholder?: string
  dark?: boolean
}

const KIND: Record<string, string> = {
  in: 'text-[#e8e4d8]',
  out: 'text-[#cfd8c7]',
  err: 'text-[#f0a58f]',
  info: 'text-[#9aa394]',
}

/** A scrollback plus a single prompt line. Enter runs; ↑/↓ walk the history. */
export function Terminal({ term, prompt, target, label, onAction, highlighted, placeholder }: Props) {
  const scroller = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const [cursor, setCursor] = useState<number | null>(null)

  useEffect(() => {
    const el = scroller.current
    if (el) el.scrollTop = el.scrollHeight
  }, [term.lines.length])

  const setDraft = (value: string) => onAction({ type: 'set_text', target, value })

  return (
    <div
      className="flex min-h-0 flex-1 flex-col bg-[#1f231e] font-mono text-[13px] leading-relaxed"
      onClick={() => inputRef.current?.focus()}
    >
      <div ref={scroller} data-sherpa-reveal="output" className="min-h-0 flex-1 overflow-auto px-3 pt-2" role="log" aria-label={`${label} output`}>
        {term.lines.map((line, i) => (
          <pre key={i} className={`break-words whitespace-pre-wrap ${KIND[line.kind]}`}>
            {line.text || ' '}
          </pre>
        ))}
      </div>
      <form
        className={`flex shrink-0 items-center gap-2 border-t border-white/10 px-3 py-2 ${ring(highlighted)}`}
        onSubmit={(e) => {
          e.preventDefault()
          setCursor(null)
          onAction({ type: 'run', target, value: term.draft })
        }}
      >
        <label htmlFor={`${target}-input`} className="shrink-0 whitespace-pre text-[#a7c79a]">
          {prompt}
          <span className="sr-only"> {label}</span>
        </label>
        <input
          id={`${target}-input`}
          ref={inputRef}
          data-sherpa-target={target}
          value={term.draft}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          placeholder={placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
            const h = term.history
            if (!h.length) return
            e.preventDefault()
            const next = e.key === 'ArrowUp' ? (cursor === null ? h.length - 1 : Math.max(0, cursor - 1)) : cursor === null ? null : cursor + 1
            if (next === null || next >= h.length) {
              setCursor(null)
              setDraft('')
            } else {
              setCursor(next)
              setDraft(h[next])
            }
          }}
          className="min-w-0 flex-1 bg-transparent text-[#f4f2ec] caret-[#a7c79a] outline-none placeholder:text-[#9aa394]"
        />
        <button type="submit" className="shrink-0 rounded border border-white/20 px-2 py-0.5 text-[11px] text-[#e8e4d8] hover:bg-white/10">
          Run ↵
        </button>
      </form>
    </div>
  )
}
