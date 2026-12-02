import { LINUX_T } from '@sherpa/shared'
import { Terminal } from '../practice/TerminalView'
import type { PracticeViewProps } from '../practice/types'
import { Panel, SimFrame } from '../practice/ui'
import { HOME, childrenOf, promptOf, tilde, type Fs, type LinuxState } from './linuxModel'

function Tree({ fs, dir, cwd, depth }: { fs: Fs; dir: string; cwd: string; depth: number }) {
  return (
    <ul className={depth ? 'ml-3 border-l border-[#252923]/10 pl-2' : ''}>
      {childrenOf(fs, dir).map((p) => {
        const name = p.slice(p.lastIndexOf('/') + 1)
        const isDir = fs[p].type === 'dir'
        return (
          <li key={p}>
            <span className={`block rounded px-1 font-mono text-[12px] ${p === cwd ? 'bg-[#CEDCC5] font-semibold' : ''}`}>
              <span aria-hidden="true">{isDir ? '▸ ' : '  '}</span>
              {name}
              {isDir ? '/' : ''}
              {p === cwd && <span className="ml-1 text-[10px] font-normal text-[#2f4a27]">← you are here</span>}
            </span>
            {isDir && <Tree fs={fs} dir={p} cwd={cwd} depth={depth + 1} />}
          </li>
        )
      })}
    </ul>
  )
}

export function LinuxView({ state, onAction, highlightedTarget }: PracticeViewProps<LinuxState>) {
  return (
    <SimFrame title={`Terminal — ${tilde(state.cwd)}`} note="practice shell: simulated, nothing touches your computer">
      <div data-sherpa-target={LINUX_T.tree} data-sherpa-reveal="files" className="flex w-56 shrink-0 flex-col border-r border-[#252923]/10 lg:w-64">
        <Panel title="Files (live view)">
          <div className="p-2">
            <p className={`rounded px-1 font-mono text-[12px] ${state.cwd === HOME ? 'bg-[#CEDCC5] font-semibold' : ''}`}>~ (/home/learner)</p>
            <Tree fs={state.fs} dir={HOME} cwd={state.cwd} depth={1} />
          </div>
        </Panel>
      </div>
      <Terminal
        term={state.term}
        prompt={promptOf(state)}
        target={LINUX_T.input}
        label="Terminal"
        onAction={onAction}
        highlighted={highlightedTarget === LINUX_T.input}
        placeholder="type a command, e.g. ls"
      />
    </SimFrame>
  )
}
