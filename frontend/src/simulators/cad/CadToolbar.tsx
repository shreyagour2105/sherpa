import { CAD_TARGET_IDS, type CadAction, type CadState } from '@sherpa/shared'
import { getExtrude, getFillet, getSketch } from './cadReducer'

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
  const inSketch = state.mode === 'sketch'
  const inExtrude = state.mode === 'extrude'
  const inFillet = state.mode === 'fillet'

  const btnClass = (targetId: string, active = false) => {
    const isHighlighted = highlightedTarget === targetId
    return [
      'px-3 py-1.5 text-xs font-medium rounded border transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed',
      active
        ? 'bg-[#56764b] text-white border-[#56764b]'
        : 'bg-white text-[#252923] border-black/15 hover:bg-[#f4f2ec]',
      isHighlighted ? 'ring-2 ring-[#56764b] ring-offset-1' : '',
    ].join(' ')
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-white border-b border-black/10 rounded-t-lg">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          data-sherpa-target={CAD_TARGET_IDS.toolbarSketch}
          className={btnClass(CAD_TARGET_IDS.toolbarSketch, inSketch)}
          disabled={inExtrude || inFillet || (!inSketch && sketch !== null)}
          onClick={() => onAction({ type: 'select_tool', target: CAD_TARGET_IDS.toolbarSketch, tool: 'sketch' })}
        >
          Sketch
        </button>

        {inSketch && (
          <>
            <button
              type="button"
              data-sherpa-target={CAD_TARGET_IDS.toolbarRectangle}
              className={btnClass(CAD_TARGET_IDS.toolbarRectangle, state.activeTool === 'rectangle')}
              disabled={!state.activeSketch?.plane}
              onClick={() =>
                onAction({ type: 'select_tool', target: CAD_TARGET_IDS.toolbarRectangle, tool: 'rectangle' })
              }
            >
              Rectangle
            </button>
            <button
              type="button"
              data-sherpa-target={CAD_TARGET_IDS.toolbarFinishSketch}
              className={btnClass(CAD_TARGET_IDS.toolbarFinishSketch)}
              disabled={!state.activeSketch?.rectangle}
              onClick={() => onAction({ type: 'finish_sketch', target: CAD_TARGET_IDS.toolbarFinishSketch })}
            >
              Finish sketch
            </button>
            <button
              type="button"
              data-sherpa-target={CAD_TARGET_IDS.toolbarCancelSketch}
              className={btnClass(CAD_TARGET_IDS.toolbarCancelSketch)}
              onClick={() => onAction({ type: 'cancel_sketch', target: CAD_TARGET_IDS.toolbarCancelSketch })}
            >
              Cancel sketch
            </button>
          </>
        )}

        <button
          type="button"
          data-sherpa-target={CAD_TARGET_IDS.toolbarExtrude}
          className={btnClass(CAD_TARGET_IDS.toolbarExtrude, inExtrude)}
          disabled={inSketch || inFillet || !sketch || extrude !== null}
          onClick={() => onAction({ type: 'select_tool', target: CAD_TARGET_IDS.toolbarExtrude, tool: 'extrude' })}
        >
          Extrude
        </button>

        <button
          type="button"
          data-sherpa-target={CAD_TARGET_IDS.toolbarFillet}
          className={btnClass(CAD_TARGET_IDS.toolbarFillet, inFillet)}
          disabled={inSketch || inExtrude || !extrude || fillet !== null}
          onClick={() => onAction({ type: 'select_tool', target: CAD_TARGET_IDS.toolbarFillet, tool: 'fillet' })}
        >
          Fillet
        </button>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          data-sherpa-target={CAD_TARGET_IDS.toolbarResetView}
          className={btnClass(CAD_TARGET_IDS.toolbarResetView)}
          onClick={() => onAction({ type: 'reset_view', target: CAD_TARGET_IDS.toolbarResetView })}
        >
          Reset view
        </button>
        <button
          type="button"
          className="px-3 py-1.5 text-xs font-medium rounded border border-black/15 bg-white text-[#252923] hover:bg-[#f4f2ec] cursor-pointer"
          onClick={onResetAll}
        >
          Reset part
        </button>
      </div>
    </div>
  )
}
