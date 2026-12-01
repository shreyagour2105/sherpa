import { GIT_T } from '@sherpa/shared'
import { Terminal } from '../practice/Terminal'
import type { PracticeViewProps } from '../practice/types'
import { Panel, SimFrame } from '../practice/ui'
import { btn, ring } from '../practice/styles'
import { PROMPT, headCommit, statusOf, type GitState } from './gitModel'

const FILE_TARGET: Record<string, string> = { 'notes.md': GIT_T.fileNotes, 'app.py': GIT_T.fileApp }

function badge(f: ReturnType<typeof statusOf>[number]) {
  if (f.untracked) return { text: 'U', title: 'Untracked: Git isn’t following this file yet', cls: 'bg-[#f3e6c8] text-[#5c4413]' }
  if (f.unstaged) return { text: 'M', title: 'Modified: changed since it was last staged', cls: 'bg-[#f6d9d3] text-[#7a2a1c]' }
  if (f.staged) return { text: 'A', title: 'Staged: will go into the next commit', cls: 'bg-[#CEDCC5] text-[#2f4a27]' }
  return null
}

export function GitView({ state, onAction, highlightedTarget }: PracticeViewProps<GitState>) {
  const hl = (id: string) => ring(highlightedTarget === id)
  const status = statusOf(state)
  const head = headCommit(state)
  const open = state.fileOpen && state.files[state.fileOpen] !== undefined ? state.fileOpen : null
  return (
    <SimFrame
      title="Terminal — ~/project"
      note="practice Git: simulated, nothing touches your computer"
      toolbar={
        <span className="rounded bg-[#F4F2EC] px-2 py-0.5 font-mono text-[11px]" aria-label="Repository state">
          {state.initialized ? `⎇ ${state.head}${head ? ` · ${head.id}` : ' · no commits'}` : 'not a Git repository'}
        </span>
      }
    >
      <div className="flex w-56 shrink-0 flex-col border-r border-[#252923]/10 lg:w-64">
        <Panel title="Files in ~/project">
          <ul className="p-2 text-sm">
            {status.map((f) => {
              const b = badge(f)
              return (
                <li key={f.path}>
                  <button
                    type="button"
                    data-sherpa-target={FILE_TARGET[f.path]}
                    aria-current={open === f.path ? 'true' : undefined}
                    onClick={() => onAction({ type: 'click', target: FILE_TARGET[f.path] })}
                    className={`flex w-full cursor-pointer items-center justify-between rounded px-2 py-1 text-left font-mono text-[13px] hover:bg-[#F4F2EC] ${open === f.path ? 'bg-[#F4F2EC]' : ''} ${hl(FILE_TARGET[f.path])}`}
                  >
                    {f.path}
                    {b && (
                      <span title={b.title} className={`rounded px-1.5 text-[10px] font-semibold ${b.cls}`}>
                        {b.text}
                        <span className="sr-only"> {b.title}</span>
                      </span>
                    )}
                  </button>
                </li>
              )
            })}
          </ul>
          <div className="space-y-1.5 border-t border-[#252923]/10 p-2">
            <p className="text-[11px] text-[#252923]/75">Your editor (saves the file instantly):</p>
            <button type="button" data-sherpa-target={GIT_T.editNotes} onClick={() => onAction({ type: 'click', target: GIT_T.editNotes })} className={`${btn} w-full ${hl(GIT_T.editNotes)}`}>
              ✎ Add a line to notes.md
            </button>
            <button type="button" data-sherpa-target={GIT_T.editApp} onClick={() => onAction({ type: 'click', target: GIT_T.editApp })} className={`${btn} w-full ${hl(GIT_T.editApp)}`}>
              ✎ Improve the greeting in app.py
            </button>
          </div>
          {open && (
            <div className="border-t border-[#252923]/10 p-2">
              <p className="mb-1 font-mono text-[11px] text-[#252923]/75">{open}</p>
              <pre className="overflow-x-auto rounded bg-[#FBFAF6] p-2 font-mono text-[12px] leading-relaxed whitespace-pre-wrap">{state.files[open]}</pre>
            </div>
          )}
        </Panel>
      </div>
      <Terminal
        term={state.term}
        prompt={PROMPT}
        target={GIT_T.input}
        label="Terminal"
        onAction={onAction}
        highlighted={highlightedTarget === GIT_T.input}
        placeholder="type a command, e.g. git status"
      />
    </SimFrame>
  )
}
