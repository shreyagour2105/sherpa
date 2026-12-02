import type { PracticeAction } from '@sherpa/shared'
import { useRef } from 'react'
import { ring } from './styles'

interface Props {
  value: string
  target: string
  label: string
  onAction: (action: PracticeAction) => void
  highlighted: boolean
  readOnly?: boolean
}

/** A plain, accessible code textarea with line numbers. Tab moves focus on, so keyboard users are never trapped. */
export function CodeEditor({ value, target, label, onAction, highlighted, readOnly }: Props) {
  const gutter = useRef<HTMLDivElement>(null)
  const lines = value.split('\n').length
  return (
    <div className={`flex min-h-0 flex-1 bg-[#FBFAF6] font-mono text-[13px] leading-[1.6] ${ring(highlighted)}`}>
      <div ref={gutter} aria-hidden="true" className="shrink-0 overflow-hidden border-r border-[#252923]/10 px-2 py-2 text-right text-[#252923]/70 select-none">
        {Array.from({ length: lines }, (_, i) => (
          <div key={i}>{i + 1}</div>
        ))}
      </div>
      <textarea
        aria-label={label}
        data-sherpa-target={target}
        value={value}
        readOnly={readOnly}
        spellCheck={false}
        autoCapitalize="off"
        autoComplete="off"
        wrap="off"
        onScroll={(e) => {
          if (gutter.current) gutter.current.scrollTop = e.currentTarget.scrollTop
        }}
        onChange={(e) => onAction({ type: 'set_text', target, value: e.target.value })}
        className="min-h-0 flex-1 resize-none bg-transparent px-3 py-2 text-[#252923] outline-none"
      />
    </div>
  )
}
