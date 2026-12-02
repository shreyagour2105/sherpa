import { CAD_TARGET_IDS, type CadAction, type CadPlane, type CadState } from '@sherpa/shared'
import { getChamfer, getExtrude, getFillet, getHoles, getSketch } from './cadReducer'

interface CadFeatureTreeProps {
  state: CadState
  onAction: (action: CadAction) => void
  highlightedTarget?: string | null
}

const PLANES: Array<{ id: CadPlane; label: string; target: string }> = [
  { id: 'top', label: 'Top plane', target: CAD_TARGET_IDS.treePlaneTop },
  { id: 'front', label: 'Front plane', target: CAD_TARGET_IDS.treePlaneFront },
  { id: 'right', label: 'Right plane', target: CAD_TARGET_IDS.treePlaneRight },
]

export function CadFeatureTree({ state, onAction, highlightedTarget }: CadFeatureTreeProps) {
  const sketch = getSketch(state)
  const extrude = getExtrude(state)
  const fillet = getFillet(state)
  const chamfer = getChamfer(state)
  const holes = getHoles(state)

  const itemClass = (targetId: string, selected: boolean) =>
    [
      'w-full text-left px-2.5 py-1.5 text-xs rounded border transition-colors cursor-pointer flex items-center justify-between',
      selected
        ? 'bg-[#cedcc5]/55 border-[#56764b] text-[#252923] font-medium'
        : 'bg-white border-transparent hover:bg-[#f4f2ec] text-[#252923]',
      highlightedTarget === targetId ? 'ring-2 ring-[#56764b]' : '',
    ].join(' ')

  return (
    <aside className="w-56 shrink-0 bg-white border border-black/10 rounded-lg p-3 flex flex-col gap-3">
      <div>
        <h2 className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 mb-1.5">Feature Tree</h2>
        <div className="space-y-1">
          {PLANES.map((plane) => {
            const isSelected =
              state.activeSketch?.plane === plane.id ||
              (state.selection?.kind === 'plane' && state.selection.id === plane.id)
            return (
              <button
                key={plane.id}
                type="button"
                data-sherpa-target={plane.target}
                className={itemClass(plane.target, isSelected)}
                onClick={() =>
                  onAction({
                    type: 'select_plane',
                    target: plane.target as CadAction['target'],
                    plane: plane.id,
                  })
                }
              >
                <span>{plane.label}</span>
                {state.activeSketch?.plane === plane.id && (
                  <span className="text-[10px] text-[#56764b] font-medium">Active</span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      <div className="border-t border-black/10 pt-2.5">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 mb-1.5">Features</h3>
        <div className="space-y-1">
          {state.activeSketch && (
            <div className="px-2.5 py-1.5 text-xs rounded bg-[#cedcc5]/40 border border-[#56764b]/50 text-[#252923]">
              Sketch 1 (editing…)
            </div>
          )}

          {sketch && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                data-sherpa-target={CAD_TARGET_IDS.treeSketch}
                className={itemClass(
                  CAD_TARGET_IDS.treeSketch,
                  state.selection?.kind === 'profile' || state.extrudeDraft?.profileId === sketch.id,
                )}
                onClick={() => onAction({ type: 'select_profile', target: CAD_TARGET_IDS.treeSketch })}
              >
                <span>{sketch.name}</span>
                <span className="text-[10px] text-neutral-500">
                  {sketch.rectangle.width}×{sketch.rectangle.height}
                </span>
              </button>
              {!extrude && state.mode === 'part' && (
                <button
                  type="button"
                  data-sherpa-target={CAD_TARGET_IDS.treeSketchEdit}
                  className={`px-2 py-1.5 text-[11px] rounded border border-black/15 bg-white hover:bg-[#f4f2ec] cursor-pointer ${
                    highlightedTarget === CAD_TARGET_IDS.treeSketchEdit ? 'ring-2 ring-[#56764b]' : ''
                  }`}
                  onClick={() => onAction({ type: 'edit_sketch', target: CAD_TARGET_IDS.treeSketchEdit })}
                >
                  Edit
                </button>
              )}
            </div>
          )}

          {extrude && (
            <button
              type="button"
              data-sherpa-target={CAD_TARGET_IDS.treeExtrude}
              className={itemClass(CAD_TARGET_IDS.treeExtrude, state.selection?.kind === 'solid')}
              onClick={() =>
                onAction({
                  type: 'select_object',
                  target: CAD_TARGET_IDS.treeExtrude,
                  selection: { kind: 'solid', id: extrude.id },
                })
              }
            >
              <span>{extrude.name}</span>
              <span className="text-[10px] text-neutral-500">{extrude.depth} mm</span>
            </button>
          )}

          {fillet && (
            <button
              type="button"
              data-sherpa-target={CAD_TARGET_IDS.treeFillet}
              className={itemClass(CAD_TARGET_IDS.treeFillet, state.selection?.kind === 'edge')}
              onClick={() =>
                onAction({
                  type: 'select_edge',
                  target: CAD_TARGET_IDS.treeFillet,
                  edgeId: fillet.edgeId,
                })
              }
            >
              <span>{fillet.name}</span>
              <span className="text-[10px] text-neutral-500">R{fillet.radius} mm</span>
            </button>
          )}

          {chamfer && (
            <button
              type="button"
              data-sherpa-target={CAD_TARGET_IDS.treeChamfer}
              className={itemClass(CAD_TARGET_IDS.treeChamfer, state.selection?.kind === 'edge')}
              onClick={() => onAction({ type: 'select_edge', target: CAD_TARGET_IDS.treeChamfer, edgeId: chamfer.edgeId })}
            >
              <span>{chamfer.name}</span>
              <span className="text-[10px] text-neutral-500">{chamfer.distance} mm</span>
            </button>
          )}

          {holes.map((h) => (
            <div key={h.id} data-sherpa-target={h.id === holes[0]?.id ? CAD_TARGET_IDS.treeHole : undefined} className="flex items-center justify-between rounded px-2 py-1.5 text-xs text-[#252923]">
              <span>{h.name}</span>
              <span className="text-[10px] text-neutral-500">Ø{h.diameter} {h.through ? 'through' : `${h.depth} mm`}</span>
            </div>
          ))}

          {!state.activeSketch && !sketch && !extrude && (
            <p className="text-xs text-neutral-500 px-1">No features yet. Start a sketch to begin.</p>
          )}
        </div>
      </div>
    </aside>
  )
}
