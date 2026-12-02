import { C_T } from '@sherpa/shared'
import { CodeEditor } from '../practice/CodeEditor'
import { Terminal } from '../practice/TerminalView'
import type { PracticeViewProps } from '../practice/types'
import { SimFrame } from '../practice/ui'
import { PROMPT, type CState } from './cModel'

export function CView({ state, onAction, highlightedTarget }: PracticeViewProps<CState>) {
  const changed = state.binary && state.binary.source !== state.source
  return (
    <SimFrame
      title={`${state.file} — editor and terminal`}
      note="practice C: simulated gcc, nothing is compiled on your computer"
      toolbar={
        <span className="rounded bg-[#F4F2EC] px-2 py-0.5 font-mono text-[11px]">
          {state.binary ? `./${state.binary.name} ${changed ? '· older than your edits' : '· up to date'}` : 'not built yet'}
        </span>
      }
    >
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex min-h-0 flex-[3] flex-col border-b border-[#252923]/10">
          <div className="flex shrink-0 items-center gap-2 border-b border-[#252923]/10 bg-[#FAF9F5] px-3 py-1 text-xs">
            <span className="font-mono font-semibold">{state.file}</span>
            {state.source !== state.original && <span className="text-[#252923]/75">· edited</span>}
          </div>
          <CodeEditor value={state.source} target={C_T.editor} label={`${state.file} source code`} onAction={onAction} highlighted={highlightedTarget === C_T.editor} />
        </div>
        <div className="flex min-h-0 flex-[2] flex-col">
          <Terminal term={state.term} prompt={PROMPT} target={C_T.input} label="Terminal" onAction={onAction} highlighted={highlightedTarget === C_T.input} placeholder={`e.g. gcc ${state.file} -o ${state.file.replace(/\.c$/, '')}`} />
        </div>
      </div>
    </SimFrame>
  )
}
