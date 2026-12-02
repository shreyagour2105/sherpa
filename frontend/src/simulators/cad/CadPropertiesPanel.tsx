import { CAD_TARGET_IDS, type CadAction, type CadState } from '@sherpa/shared'
import { useState } from 'react'
import { getChamfer, getExtrude, getFillet, getHoles, getSketch } from './cadReducer'

interface CadPropertiesPanelProps {
  state: CadState
  onAction: (action: CadAction) => void
  highlightedTarget?: string | null
}

function DimensionInput({
  id,
  label,
  targetId,
  value,
  step = '1',
  min = '1',
  max = '500',
  highlighted,
  onCommit,
}: {
  id: string
  label: string
  targetId: string
  value: number
  step?: string
  min?: string
  max?: string
  highlighted: boolean
  onCommit: (next: number) => void
}) {
  const [focused, setFocused] = useState(false)
  const [draft, setDraft] = useState(String(value))

  const commit = () => {
    const parsed = Number.parseFloat(draft)
    onCommit(parsed)
  }

  return (
    <label htmlFor={id} className="block space-y-1">
      <span className="text-xs font-medium text-[#252923]">{label}</span>
      <div className="flex gap-1.5">
        <input
          id={id}
          type="number"
          step={step}
          min={min}
          max={max}
          data-sherpa-target={targetId}
          value={focused ? draft : String(value)}
          onFocus={() => {
            setDraft(String(value))
            setFocused(true)
          }}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              commit()
            }
          }}
          onBlur={() => {
            if (Number.parseFloat(draft) !== value) {
              commit()
            }
            setFocused(false)
          }}
          className={`w-full px-2.5 py-1.5 text-xs rounded border bg-white text-[#252923] ${
            highlighted ? 'ring-2 ring-[#56764b] border-[#56764b]' : 'border-black/20'
          }`}
        />
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={commit}
          className="px-2 py-1 text-[11px] font-medium rounded border border-black/15 bg-[#f4f2ec] hover:bg-[#cedcc5]/50 cursor-pointer"
        >
          Set
        </button>
      </div>
    </label>
  )
}

export function CadPropertiesPanel({ state, onAction, highlightedTarget }: CadPropertiesPanelProps) {
  const sketch = getSketch(state)
  const extrude = getExtrude(state)
  const fillet = getFillet(state)
  const chamfer = getChamfer(state)
  void chamfer
  const isCircleSketch = state.activeSketch?.shape === 'circle'
  const holes = getHoles(state)
  const rect = state.activeSketch?.rectangle ?? null

  return (
    <aside className="w-64 shrink-0 bg-white border border-black/10 rounded-lg p-3 flex flex-col gap-3">
      <h2 className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">Properties</h2>

      {state.mode === 'sketch' && (
        <div className="space-y-3">
          <div className="text-xs text-neutral-600">
            Plane:{' '}
            <span className="font-medium text-[#252923]">
              {state.activeSketch?.plane ? state.activeSketch.plane.toUpperCase() : 'Select a plane'}
            </span>
          </div>

          {state.activeSketch?.plane && !rect && state.activeTool === 'circle' && (
            <div className="space-y-2 pt-1 border-t border-black/10">
              <p className="text-xs text-neutral-600">Place a circle centred on the origin, then set its diameter.</p>
              <button
                type="button"
                data-sherpa-target={CAD_TARGET_IDS.propsPlaceCircle}
                onClick={() => onAction({ type: 'draw_circle', target: CAD_TARGET_IDS.propsPlaceCircle, x: 0, y: 0, diameter: 30 })}
                className="w-full px-2.5 py-1.5 text-xs font-medium rounded border border-black/15 bg-[#f4f2ec] hover:bg-[#cedcc5]/50 cursor-pointer"
              >
                Place Ø30 mm circle
              </button>
            </div>
          )}

          {state.activeSketch?.plane && !rect && state.activeTool !== 'circle' && (
            <div className="space-y-2 pt-1 border-t border-black/10">
              <p className="text-xs text-neutral-600">
                Choose <strong>Rectangle</strong> and drag in the 3D viewport, or place a starter rectangle:
              </p>
              <button
                type="button"
                data-sherpa-target={CAD_TARGET_IDS.propsPlaceRectangle}
                disabled={state.activeTool !== 'rectangle'}
                onClick={() =>
                  onAction({
                    type: 'draw_rectangle',
                    target: CAD_TARGET_IDS.propsPlaceRectangle,
                    x1: -20,
                    y1: -15,
                    x2: 20,
                    y2: 15,
                  })
                }
                className="w-full px-2.5 py-1.5 text-xs font-medium rounded border border-black/15 bg-[#f4f2ec] hover:bg-[#cedcc5]/50 disabled:opacity-45 cursor-pointer"
              >
                Place 40 × 30 mm rectangle
              </button>
            </div>
          )}

          {rect && isCircleSketch && (
            <div className="space-y-2.5 pt-1 border-t border-black/10">
              <DimensionInput
                id="cad-diameter-input"
                label="Diameter (mm)"
                targetId={CAD_TARGET_IDS.propsDiameter}
                value={rect.width}
                highlighted={highlightedTarget === CAD_TARGET_IDS.propsDiameter}
                onCommit={(value) => onAction({ type: 'set_circle_diameter', target: CAD_TARGET_IDS.propsDiameter, value })}
              />
            </div>
          )}

          {rect && (
            <div className="space-y-1.5 pt-1 border-t border-black/10">
              <span className="text-xs font-medium text-[#252923]">Constraints</span>
              <div className="flex gap-2">
                {!isCircleSketch && (
                  <button
                    type="button"
                    data-sherpa-target={CAD_TARGET_IDS.propsConstraintEqual}
                    disabled={state.activeSketch?.constraints?.includes('equal')}
                    onClick={() => onAction({ type: 'apply_constraint', target: CAD_TARGET_IDS.propsConstraintEqual, constraint: 'equal' })}
                    className="flex-1 px-2 py-1.5 text-xs rounded border border-black/15 bg-white hover:bg-[#f4f2ec] disabled:opacity-45 cursor-pointer"
                  >
                    Equal sides
                  </button>
                )}
                <button
                  type="button"
                  data-sherpa-target={CAD_TARGET_IDS.propsConstraintCentered}
                  disabled={state.activeSketch?.constraints?.includes('centered')}
                  onClick={() => onAction({ type: 'apply_constraint', target: CAD_TARGET_IDS.propsConstraintCentered, constraint: 'centered' })}
                  className="flex-1 px-2 py-1.5 text-xs rounded border border-black/15 bg-white hover:bg-[#f4f2ec] disabled:opacity-45 cursor-pointer"
                >
                  Centred
                </button>
              </div>
            </div>
          )}

          {rect && !isCircleSketch && (
            <div className="space-y-2.5 pt-1 border-t border-black/10">
              <DimensionInput
                id="cad-width-input"
                label="Width (mm)"
                targetId={CAD_TARGET_IDS.propsWidth}
                value={rect.width}
                highlighted={highlightedTarget === CAD_TARGET_IDS.propsWidth}
                onCommit={(value) =>
                  onAction({ type: 'set_dimension', target: CAD_TARGET_IDS.propsWidth, dimension: 'width', value })
                }
              />
              <DimensionInput
                id="cad-height-input"
                label="Height (mm)"
                targetId={CAD_TARGET_IDS.propsHeight}
                value={rect.height}
                highlighted={highlightedTarget === CAD_TARGET_IDS.propsHeight}
                onCommit={(value) =>
                  onAction({ type: 'set_dimension', target: CAD_TARGET_IDS.propsHeight, dimension: 'height', value })
                }
              />
            </div>
          )}
        </div>
      )}

      {state.mode === 'extrude' && state.extrudeDraft && (
        <div className="space-y-3">
          <div className="space-y-1">
            <span className="text-xs font-medium text-[#252923]">Profile</span>
            <button
              type="button"
              data-sherpa-target={CAD_TARGET_IDS.propsExtrudeProfile}
              onClick={() => onAction({ type: 'select_profile', target: CAD_TARGET_IDS.propsExtrudeProfile })}
              className={`w-full text-left px-2.5 py-1.5 text-xs rounded border cursor-pointer ${
                state.extrudeDraft.profileId
                  ? 'bg-[#cedcc5]/55 border-[#56764b] text-[#252923] font-medium'
                  : 'bg-[#f4f2ec] border-black/15 text-neutral-600'
              }`}
            >
              {state.extrudeDraft.profileId ? 'Sketch 1 profile selected' : 'Click to select Sketch 1 profile'}
            </button>
          </div>

          <DimensionInput
            id="cad-depth-input"
            label="Depth (mm)"
            targetId={CAD_TARGET_IDS.propsDepth}
            value={state.extrudeDraft.depth}
            highlighted={highlightedTarget === CAD_TARGET_IDS.propsDepth}
            onCommit={(value) =>
              onAction({ type: 'set_extrude_depth', target: CAD_TARGET_IDS.propsDepth, value })
            }
          />

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              data-sherpa-target={CAD_TARGET_IDS.propsExtrudeConfirm}
              onClick={() => onAction({ type: 'confirm_extrude', target: CAD_TARGET_IDS.propsExtrudeConfirm })}
              className={`flex-1 px-3 py-1.5 text-xs font-medium rounded bg-[#56764b] text-white hover:bg-[#47623d] cursor-pointer ${
                highlightedTarget === CAD_TARGET_IDS.propsExtrudeConfirm ? 'ring-2 ring-[#56764b] ring-offset-1' : ''
              }`}
            >
              Confirm
            </button>
            <button
              type="button"
              data-sherpa-target={CAD_TARGET_IDS.propsExtrudeCancel}
              onClick={() => onAction({ type: 'cancel_extrude', target: CAD_TARGET_IDS.propsExtrudeCancel })}
              className="px-3 py-1.5 text-xs font-medium rounded border border-black/15 bg-white hover:bg-[#f4f2ec] cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {state.mode === 'fillet' && state.filletDraft && (
        <div className="space-y-3">
          <div className="space-y-1">
            <span className="text-xs font-medium text-[#252923]">Target edge</span>
            <button
              type="button"
              data-sherpa-target={CAD_TARGET_IDS.propsFilletEdge}
              onClick={() =>
                onAction({
                  type: 'select_edge',
                  target: CAD_TARGET_IDS.propsFilletEdge,
                  edgeId: state.filletDraft?.edgeId ?? 'edge-top-front',
                })
              }
              className={`w-full text-left px-2.5 py-1.5 text-xs rounded border cursor-pointer ${
                state.filletDraft.edgeId
                  ? 'bg-[#cedcc5]/55 border-[#56764b] text-[#252923] font-medium'
                  : 'bg-[#f4f2ec] border-black/15 text-neutral-600'
              }`}
            >
              {state.filletDraft.edgeId ? `Selected: ${state.filletDraft.edgeId}` : 'Click a top edge in 3D'}
            </button>
          </div>

          <DimensionInput
            id="cad-fillet-radius-input"
            label="Radius (mm)"
            targetId={CAD_TARGET_IDS.propsFilletRadius}
            value={state.filletDraft.radius}
            step="0.5"
            min="0.5"
            max="50"
            highlighted={highlightedTarget === CAD_TARGET_IDS.propsFilletRadius}
            onCommit={(value) =>
              onAction({ type: 'set_fillet_radius', target: CAD_TARGET_IDS.propsFilletRadius, value })
            }
          />

          <p className="text-[11px] text-neutral-500">
            Practice approximation: rounds all block edges uniformly at the chosen radius.
          </p>

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              data-sherpa-target={CAD_TARGET_IDS.propsFilletConfirm}
              onClick={() => onAction({ type: 'confirm_fillet', target: CAD_TARGET_IDS.propsFilletConfirm })}
              className={`flex-1 px-3 py-1.5 text-xs font-medium rounded bg-[#56764b] text-white hover:bg-[#47623d] cursor-pointer ${
                highlightedTarget === CAD_TARGET_IDS.propsFilletConfirm ? 'ring-2 ring-[#56764b] ring-offset-1' : ''
              }`}
            >
              Confirm
            </button>
            <button
              type="button"
              data-sherpa-target={CAD_TARGET_IDS.propsFilletCancel}
              onClick={() => onAction({ type: 'cancel_fillet', target: CAD_TARGET_IDS.propsFilletCancel })}
              className="px-3 py-1.5 text-xs font-medium rounded border border-black/15 bg-white hover:bg-[#f4f2ec] cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {state.mode === 'chamfer' && state.chamferDraft && (
        <div className="space-y-3">
          <div className="space-y-1">
            <span className="text-xs font-medium text-[#252923]">Target edge</span>
            <button
              type="button"
              onClick={() => onAction({ type: 'select_edge', target: CAD_TARGET_IDS.toolbarChamfer, edgeId: state.chamferDraft?.edgeId ?? 'edge-top-front' })}
              className={`w-full text-left px-2.5 py-1.5 text-xs rounded border cursor-pointer ${
                state.chamferDraft.edgeId ? 'bg-[#cedcc5]/55 border-[#56764b] text-[#252923] font-medium' : 'bg-[#f4f2ec] border-black/15 text-neutral-600'
              }`}
            >
              {state.chamferDraft.edgeId ? `Selected: ${state.chamferDraft.edgeId}` : 'Click a top edge in 3D'}
            </button>
          </div>
          <DimensionInput
            id="cad-chamfer-distance-input"
            label="Distance (mm)"
            targetId={CAD_TARGET_IDS.propsChamferDistance}
            value={state.chamferDraft.distance}
            step="0.5"
            min="0.5"
            max="50"
            highlighted={highlightedTarget === CAD_TARGET_IDS.propsChamferDistance}
            onCommit={(value) => onAction({ type: 'set_chamfer_distance', target: CAD_TARGET_IDS.propsChamferDistance, value })}
          />
          <div className="flex gap-2 pt-1">
            <button
              type="button"
              data-sherpa-target={CAD_TARGET_IDS.propsChamferConfirm}
              onClick={() => onAction({ type: 'confirm_chamfer', target: CAD_TARGET_IDS.propsChamferConfirm })}
              className={`flex-1 px-3 py-1.5 text-xs font-medium rounded bg-[#56764b] text-white hover:bg-[#47623d] cursor-pointer ${
                highlightedTarget === CAD_TARGET_IDS.propsChamferConfirm ? 'ring-2 ring-[#56764b] ring-offset-1' : ''
              }`}
            >
              Confirm
            </button>
            <button
              type="button"
              data-sherpa-target={CAD_TARGET_IDS.propsChamferCancel}
              onClick={() => onAction({ type: 'cancel_chamfer', target: CAD_TARGET_IDS.propsChamferCancel })}
              className="px-3 py-1.5 text-xs font-medium rounded border border-black/15 bg-white hover:bg-[#f4f2ec] cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {state.mode === 'hole' && state.holeDraft && extrude && sketch && (
        <div className="space-y-3">
          <p className="text-[11px] text-neutral-600">
            Sketch a circle on the top face, then Extrude Cut it. Click the face in 3D or type the centre.
          </p>
          <DimensionInput id="cad-hole-x" label="Centre X (mm)" targetId={CAD_TARGET_IDS.propsHoleX} value={state.holeDraft.x} step="0.5" min="-250" max="250" highlighted={highlightedTarget === CAD_TARGET_IDS.propsHoleX}
            onCommit={(value) => onAction({ type: 'set_hole', target: CAD_TARGET_IDS.propsHoleX, field: 'x', value })} />
          <DimensionInput id="cad-hole-y" label="Centre Y (mm)" targetId={CAD_TARGET_IDS.propsHoleY} value={state.holeDraft.y} step="0.5" min="-250" max="250" highlighted={highlightedTarget === CAD_TARGET_IDS.propsHoleY}
            onCommit={(value) => onAction({ type: 'set_hole', target: CAD_TARGET_IDS.propsHoleY, field: 'y', value })} />
          <DimensionInput id="cad-hole-diameter" label="Diameter (mm)" targetId={CAD_TARGET_IDS.propsHoleDiameter} value={state.holeDraft.diameter} step="0.5" min="1" max="100" highlighted={highlightedTarget === CAD_TARGET_IDS.propsHoleDiameter}
            onCommit={(value) => onAction({ type: 'set_hole', target: CAD_TARGET_IDS.propsHoleDiameter, field: 'diameter', value })} />
          <label className="flex items-center gap-2 text-xs font-medium text-[#252923]">
            <input type="checkbox" data-sherpa-target={CAD_TARGET_IDS.propsHoleThrough} checked={state.holeDraft.through}
              onChange={(e) => onAction({ type: 'set_hole_through', target: CAD_TARGET_IDS.propsHoleThrough, through: e.target.checked })} />
            Through all
          </label>
          {!state.holeDraft.through && (
            <DimensionInput id="cad-hole-depth" label="Blind depth (mm)" targetId={CAD_TARGET_IDS.propsHoleDepth} value={state.holeDraft.depth} step="0.5" min="0.5" max="500" highlighted={highlightedTarget === CAD_TARGET_IDS.propsHoleDepth}
              onCommit={(value) => onAction({ type: 'set_hole', target: CAD_TARGET_IDS.propsHoleDepth, field: 'depth', value })} />
          )}
          <div className="flex gap-2 pt-1">
            <button type="button" data-sherpa-target={CAD_TARGET_IDS.propsHoleConfirm} onClick={() => onAction({ type: 'confirm_hole', target: CAD_TARGET_IDS.propsHoleConfirm })}
              className="flex-1 px-3 py-1.5 text-xs font-medium rounded bg-[#56764b] text-white hover:bg-[#47623d] cursor-pointer">Cut hole</button>
            <button type="button" data-sherpa-target={CAD_TARGET_IDS.propsHoleCancel} onClick={() => onAction({ type: 'cancel_hole', target: CAD_TARGET_IDS.propsHoleCancel })}
              className="px-3 py-1.5 text-xs font-medium rounded border border-black/15 bg-white hover:bg-[#f4f2ec] cursor-pointer">Cancel</button>
          </div>
        </div>
      )}

      {state.mode === 'part' && (
        <div className="space-y-2 text-xs text-neutral-600">
          {extrude && sketch ? (
            <div className="space-y-1">
              <p className="font-medium text-[#252923]">{fillet ? 'Filleted part ready' : 'Solid part ready'}</p>
              <p>
                Block: {sketch.rectangle.width} × {sketch.rectangle.height} × {extrude.depth} mm
              </p>
              <p>Plane: {sketch.plane.toUpperCase()}</p>
              {fillet && <p>Fillet: R{fillet.radius} mm</p>}
              {holes.map((h) => (
                <p key={h.id}>{h.name}: Ø{h.diameter} at ({h.x}, {h.y}), {h.through ? 'through' : `${h.depth} mm deep`}</p>
              ))}
              {state.selection?.kind === 'edge' && (
                <p className="text-[#56764b] font-medium">Selected edge: {state.selection.id}</p>
              )}
            </div>
          ) : sketch ? (
            <div className="space-y-1">
              <p className="font-medium text-[#252923]">Sketch 1 finished</p>
              <p>
                {sketch.rectangle.width} × {sketch.rectangle.height} mm on {sketch.plane.toUpperCase()}
              </p>
              <p>Select Extrude to turn this profile into a 3D solid.</p>
            </div>
          ) : (
            <p>Click Sketch in the toolbar and choose a plane to start.</p>
          )}
        </div>
      )}
    </aside>
  )
}
