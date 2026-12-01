import type { CadAction, CadState } from '@sherpa/shared'
import { CadFeatureTree } from './CadFeatureTree'
import { CadPropertiesPanel } from './CadPropertiesPanel'
import { CadToolbar } from './CadToolbar'
import { CadViewport } from './CadViewport'

interface CadSimulatorProps {
  state: CadState
  onAction: (action: CadAction) => void
  onResetAll: () => void
  highlightedTarget?: string | null
}

export function CadSimulator({ state, onAction, onResetAll, highlightedTarget }: CadSimulatorProps) {
  return (
    <section aria-label="3D CAD Simulator" className="flex flex-col h-full bg-[#f4f2ec] border border-black/10 rounded-lg">
      <CadToolbar state={state} onAction={onAction} onResetAll={onResetAll} highlightedTarget={highlightedTarget} />

      <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-3 p-3">
        <CadFeatureTree state={state} onAction={onAction} highlightedTarget={highlightedTarget} />
        <div className="flex-1 min-w-0 min-h-[420px]">
          <CadViewport state={state} onAction={onAction} highlightedTarget={highlightedTarget} />
        </div>
        <CadPropertiesPanel state={state} onAction={onAction} highlightedTarget={highlightedTarget} />
      </div>

      <footer className="px-3 py-1.5 border-t border-black/10 bg-white/80 rounded-b-lg flex items-center justify-between text-xs">
        <span className="text-neutral-600">
          Mode: <strong className="text-[#252923]">{state.mode}</strong> · Tool:{' '}
          <strong className="text-[#252923]">{state.activeTool}</strong>
        </span>
        {state.lastAction?.message && (
          <span className={state.lastAction.ok ? 'text-[#56764b] font-medium' : 'text-red-700 font-medium'}>
            {state.lastAction.message}
          </span>
        )}
      </footer>
    </section>
  )
}
