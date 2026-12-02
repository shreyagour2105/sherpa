import { CAD_TARGET_IDS, type CadAction, type CadState } from '@sherpa/shared'
import { Box, Check, Circle, CircleDashed, Slice, Pencil, Redo2, RefreshCw, RotateCcw, Spline, Square, Undo2, X } from 'lucide-react'
import { CAD_LIMITS } from '@sherpa/shared'
import { getChamfer, getExtrude, getFillet, getHoles, getSketch } from './cadReducer'

interface CadToolbarProps {
  state: CadState
  onAction: (action: CadAction) => void
  onResetAll: () => void
  highlightedTarget?: string | null
}

export function CadToolbar({ state, onAction, onResetAll, highlightedTarget }: CadToolbarProps) {
  const sketch = getSketch(state)
  const extrude = getExtrude(state)
  const fillet = getFillet(state)
  const chamfer = getChamfer(state)
  const inChamfer = state.mode === 'chamfer'
  const isCircle = (getSketch(state)?.shape ?? 'rectangle') === 'circle'
  const inSketch = state.mode === 'sketch'
  const inExtrude = state.mode === 'extrude'
  const inFillet = state.mode === 'fillet'
  const inHole = state.mode === 'hole'
  const holes = getHoles(state)
  const lastIsHole = state.features[state.features.length - 1]?.type === 'hole'

  const btnClass = (targetId: string, active = false) => {
    const isHighlighted = highlightedTarget === targetId
    return [
      'inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded border transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed',
      active
        ? 'bg-[#56764b] text-white border-[#56764b]'
        : 'bg-white text-[#252923] border-black/15 hover:bg-[#f4f2ec]',
      isHighlighted ? 'ring-2 ring-[#56764b] ring-offset-1' : '',
    ].join(' ')
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 bg-white border-b border-black/10">
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          data-sherpa-target={CAD_TARGET_IDS.toolbarSketch}
          className={btnClass(CAD_TARGET_IDS.toolbarSketch, inSketch)}
          disabled={inExtrude || inFillet || inChamfer || inHole || (!inSketch && sketch !== null)}
          onClick={() => onAction({ type: 'select_tool', target: CAD_TARGET_IDS.toolbarSketch, tool: 'sketch' })}
        >
          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Sketch</span>
        </button>

        {inSketch && (
          <>
            <button
              type="button"
              data-sherpa-target={CAD_TARGET_IDS.toolbarCircle}
              className={btnClass(CAD_TARGET_IDS.toolbarCircle, state.activeTool === 'circle')}
              disabled={!state.activeSketch?.plane}
              onClick={() => onAction({ type: 'select_tool', target: CAD_TARGET_IDS.toolbarCircle, tool: 'circle' })}
            >
              <Circle className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Circle</span>
            </button>
            <button
              type="button"
              data-sherpa-target={CAD_TARGET_IDS.toolbarRectangle}
              className={btnClass(CAD_TARGET_IDS.toolbarRectangle, state.activeTool === 'rectangle')}
              disabled={!state.activeSketch?.plane}
              onClick={() =>
                onAction({ type: 'select_tool', target: CAD_TARGET_IDS.toolbarRectangle, tool: 'rectangle' })
              }
            >
              <Square className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Rectangle</span>
            </button>
            <button
              type="button"
              data-sherpa-target={CAD_TARGET_IDS.toolbarFinishSketch}
              className={btnClass(CAD_TARGET_IDS.toolbarFinishSketch)}
              disabled={!state.activeSketch?.rectangle}
              onClick={() => onAction({ type: 'finish_sketch', target: CAD_TARGET_IDS.toolbarFinishSketch })}
            >
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Finish sketch</span>
            </button>
            <button
              type="button"
              data-sherpa-target={CAD_TARGET_IDS.toolbarCancelSketch}
              className={btnClass(CAD_TARGET_IDS.toolbarCancelSketch)}
              onClick={() => onAction({ type: 'cancel_sketch', target: CAD_TARGET_IDS.toolbarCancelSketch })}
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Cancel</span>
            </button>
          </>
        )}

        <div className="h-4 w-px bg-black/10 mx-0.5" aria-hidden="true" />

        <button
          type="button"
          data-sherpa-target={CAD_TARGET_IDS.toolbarExtrude}
          className={btnClass(CAD_TARGET_IDS.toolbarExtrude, inExtrude)}
          disabled={inSketch || inFillet || inChamfer || inHole || !sketch || extrude !== null}
          onClick={() => onAction({ type: 'select_tool', target: CAD_TARGET_IDS.toolbarExtrude, tool: 'extrude' })}
        >
          <Box className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Extrude</span>
        </button>

        <button
          type="button"
          data-sherpa-target={CAD_TARGET_IDS.toolbarFillet}
          className={btnClass(CAD_TARGET_IDS.toolbarFillet, inFillet)}
          disabled={inSketch || inExtrude || inChamfer || inHole || !extrude || isCircle || fillet !== null || chamfer !== null || holes.length > 0}
          onClick={() => onAction({ type: 'select_tool', target: CAD_TARGET_IDS.toolbarFillet, tool: 'fillet' })}
        >
          <Spline className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Fillet</span>
        </button>

        <button
          type="button"
          data-sherpa-target={CAD_TARGET_IDS.toolbarChamfer}
          className={btnClass(CAD_TARGET_IDS.toolbarChamfer, inChamfer)}
          disabled={inSketch || inExtrude || inFillet || inHole || !extrude || isCircle || fillet !== null || chamfer !== null || holes.length > 0}
          onClick={() => onAction({ type: 'select_tool', target: CAD_TARGET_IDS.toolbarChamfer, tool: 'chamfer' })}
        >
          <Slice className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Chamfer</span>
        </button>

        <button
          type="button"
          data-sherpa-target={CAD_TARGET_IDS.toolbarHole}
          className={btnClass(CAD_TARGET_IDS.toolbarHole, inHole)}
          disabled={inSketch || inExtrude || inFillet || inChamfer || !extrude || isCircle || fillet !== null || chamfer !== null || (!inHole && holes.length >= CAD_LIMITS.hole.maxCount)}
          onClick={() => onAction({ type: 'select_tool', target: CAD_TARGET_IDS.toolbarHole, tool: 'hole' })}
        >
          <CircleDashed className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Hole</span>
        </button>

        <button
          type="button"
          data-sherpa-target={CAD_TARGET_IDS.toolbarUndo}
          aria-label="Undo last hole"
          title="Undo last hole"
          className={btnClass(CAD_TARGET_IDS.toolbarUndo)}
          disabled={state.mode !== 'part' || !lastIsHole}
          onClick={() => onAction({ type: 'undo', target: CAD_TARGET_IDS.toolbarUndo })}
        >
          <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="sr-only">Undo</span>
        </button>
        <button
          type="button"
          data-sherpa-target={CAD_TARGET_IDS.toolbarRedo}
          aria-label="Redo hole"
          title="Redo hole"
          className={btnClass(CAD_TARGET_IDS.toolbarRedo)}
          disabled={state.mode !== 'part' || state.redoHoles.length === 0}
          onClick={() => onAction({ type: 'redo', target: CAD_TARGET_IDS.toolbarRedo })}
        >
          <Redo2 className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="sr-only">Redo</span>
        </button>
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          data-sherpa-target={CAD_TARGET_IDS.toolbarResetView}
          className={btnClass(CAD_TARGET_IDS.toolbarResetView)}
          onClick={() => onAction({ type: 'reset_view', target: CAD_TARGET_IDS.toolbarResetView })}
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Reset view</span>
        </button>
        <button
          type="button"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded border border-black/15 bg-white text-[#252923] hover:bg-[#f4f2ec] cursor-pointer"
          onClick={onResetAll}
        >
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Reset part</span>
        </button>
      </div>
    </div>
  )
}
