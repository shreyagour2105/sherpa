import type { CadAction, CadState } from '@sherpa/shared'
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { useState } from 'react'
import { CadFeatureTree } from './CadFeatureTree'
import { CadPropertiesPanel } from './CadPropertiesPanel'
import { CadToolbar } from './CadToolbar'
import { CadViewport, type ScreenRect } from './CadViewport'

interface CadSimulatorProps {
  state: CadState
  onAction: (action: CadAction) => void
  onResetAll: () => void
  highlightedTarget?: string | null
  onSceneTargets?: (rects: Record<string, ScreenRect>) => void
  devMode?: boolean
}

export function CadSimulator({
  state,
  onAction,
  onResetAll,
  highlightedTarget,
  onSceneTargets,
  devMode = false,
}: CadSimulatorProps) {
  const [treeOpen, setTreeOpen] = useState(true)

  return (
    <section aria-label="3D CAD Simulator" className="flex flex-col flex-1 min-h-0 bg-[#f4f2ec] border border-black/10 rounded-lg overflow-hidden">
      <CadToolbar state={state} onAction={onAction} onResetAll={onResetAll} highlightedTarget={highlightedTarget} />

      <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-2.5 p-2.5 relative">
        {treeOpen ? (
          <div className="relative flex flex-col shrink-0">
            <CadFeatureTree state={state} onAction={onAction} highlightedTarget={highlightedTarget} />
            <button
              type="button"
              aria-label="Collapse feature tree"
              title="Collapse feature tree"
              onClick={() => setTreeOpen(false)}
              className="hidden lg:flex items-center justify-center absolute top-2.5 right-2.5 p-1 rounded text-neutral-500 hover:text-[#252923] hover:bg-[#f4f2ec] cursor-pointer"
            >
              <PanelLeftClose className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            aria-label="Expand feature tree"
            title="Expand feature tree"
            onClick={() => setTreeOpen(true)}
            className="hidden lg:inline-flex items-center gap-1 self-start px-2 py-1.5 text-xs font-medium bg-white border border-black/10 rounded-md hover:bg-[#f4f2ec] cursor-pointer"
          >
            <PanelLeftOpen className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Tree</span>
          </button>
        )}

        <div className="flex-1 min-w-0 min-h-[380px]">
          <CadViewport
            state={state}
            onAction={onAction}
            highlightedTarget={highlightedTarget}
            onSceneTargets={onSceneTargets}
          />
        </div>

        <CadPropertiesPanel state={state} onAction={onAction} highlightedTarget={highlightedTarget} />
      </div>

      {(devMode || (state.lastAction?.message && !state.lastAction.ok)) && (
        <footer className="px-3 py-1 border-t border-black/10 bg-white/85 flex items-center justify-between text-xs">
          {devMode ? (
            <span className="text-neutral-500 font-mono text-[11px]">
              mode={state.mode} tool={state.activeTool} rev={state.revision}
            </span>
          ) : (
            <span />
          )}
          {state.lastAction?.message && (
            <span className={state.lastAction.ok ? 'text-[#56764b] font-medium' : 'text-red-700 font-medium'}>
              {state.lastAction.message}
            </span>
          )}
        </footer>
      )}
    </section>
  )
}
