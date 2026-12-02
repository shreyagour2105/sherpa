import { PY_T } from '@sherpa/shared'
import { Terminal } from '../practice/TerminalView'
import type { PracticeViewProps } from '../practice/types'
import { Panel, SimFrame } from '../practice/ui'
import { repr, typeName } from './pyLang'
import { promptOf, type PyState } from './pyModel'

export function PythonView({ state, onAction, highlightedTarget }: PracticeViewProps<PyState>) {
  return (
    <SimFrame title="Python 3 — interactive prompt" note="practice subset: simulated, nothing runs on your computer">
      <Terminal
        term={state.term}
        prompt={promptOf(state)}
        target={PY_T.input}
        label="Python prompt"
        onAction={onAction}
        highlighted={highlightedTarget === PY_T.input}
        placeholder={state.block ? 'indent the next line, or press Enter on an empty line to run' : 'type Python, e.g. name = "Ada"'}
      />
      <div data-sherpa-target={PY_T.vars} data-sherpa-reveal="variables" className="flex w-64 shrink-0 flex-col border-l border-[#252923]/10 lg:w-72">
        <Panel title="Variables">
          {state.vars.length === 0 ? (
            <p className="p-3 text-xs text-[#252923]/75">No variables yet. name = "Ada" makes one.</p>
          ) : (
            <table className="w-full text-left font-mono text-[12px]">
              <thead>
                <tr className="text-[#252923]/75">
                  <th className="px-3 py-1 font-medium">Name</th>
                  <th className="px-2 py-1 font-medium">Type</th>
                  <th className="px-2 py-1 font-medium">Value</th>
                </tr>
              </thead>
              <tbody>
                {state.vars.map(([n, v]) => (
                  <tr key={n} className="border-t border-[#252923]/5">
                    <td className="px-3 py-1">{n}</td>
                    <td className="px-2 py-1 text-[#252923]/75">{typeName(v)}</td>
                    <td className="max-w-[9rem] truncate px-2 py-1" title={repr(v)}>
                      {repr(v)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>
      </div>
    </SimFrame>
  )
}
