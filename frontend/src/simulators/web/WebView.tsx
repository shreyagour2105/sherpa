import { WEB_T } from '@sherpa/shared'
import { CodeEditor } from '../practice/CodeEditor'
import { ring, tabCls } from '../practice/styles'
import type { PracticeViewProps } from '../practice/types'
import { SimFrame } from '../practice/ui'
import { Preview } from './Preview'
import { FILE, TAB_TARGET, type WebState, type WebTab } from './webModel'

export function WebView({ state, onAction, highlightedTarget }: PracticeViewProps<WebState>) {
  const value = state[state.tab]
  return (
    <SimFrame title="Practice web editor" note="your page renders safely below — scripts are interpreted, never run">
      <div className="flex min-w-0 flex-1 flex-col border-r border-[#252923]/10">
        <div role="tablist" aria-label="Files" className="flex shrink-0 border-b border-[#252923]/10 px-2">
          {(Object.keys(FILE) as WebTab[]).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={state.tab === t}
              data-sherpa-target={TAB_TARGET[t]}
              onClick={() => onAction({ type: 'click', target: TAB_TARGET[t] })}
              className={`${tabCls(state.tab === t)} font-mono ${ring(highlightedTarget === TAB_TARGET[t])}`}
            >
              {FILE[t]}
            </button>
          ))}
        </div>
        <CodeEditor value={value} target={WEB_T.editor} label={`${FILE[state.tab]} source`} onAction={onAction} highlighted={highlightedTarget === WEB_T.editor} />
      </div>
      <div data-sherpa-target={WEB_T.preview} data-sherpa-reveal="preview" className="flex w-[42%] shrink-0 flex-col bg-[#F4F2EC]">
        <div className="flex shrink-0 items-center gap-2 border-b border-[#252923]/10 bg-white px-3 py-1.5">
          <span className="text-[11px] font-semibold tracking-wide text-[#252923]/75 uppercase">Preview</span>
          <span className="min-w-0 flex-1 truncate rounded bg-[#F4F2EC] px-2 py-0.5 font-mono text-[11px] text-[#252923]/80">index.html — updates as you type</span>
        </div>
        <div className="min-h-0 flex-1 overflow-auto p-3">
          <div className="min-h-full rounded border border-[#252923]/10 shadow-sm">
            <Preview html={state.html} css={state.css} count={state.count} onAction={onAction} highlighted={highlightedTarget} />
          </div>
        </div>
      </div>
    </SimFrame>
  )
}
