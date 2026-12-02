import {
  CAD_LIMITS,
  type CadAction,
  type CadChamferFeature,
  type CadConstraint,
  type CadExtrudeFeature,
  type CadFilletFeature,
  type CadHoleFeature,
  type CadPlane,
  type CadRectangle,
  type CadSketchFeature,
  type CadState,
} from '@sherpa/shared'

/**
 * Deterministic CAD state machine. Every learner action produces a new state
 * with `lastAction` describing whether it was accepted; rejected actions
 * leave the model untouched. Rendering is derived solely from this state, so
 * the viewport and lesson validation can never disagree.
 */

export const SKETCH_ID = 'sketch-1'
export const EXTRUDE_ID = 'extrude-1'
export const FILLET_ID = 'fillet-1'
export const CHAMFER_ID = 'chamfer-1'
export const DEFAULT_CHAMFER_DISTANCE = 2
export const DEFAULT_CIRCLE_DIAMETER = 30
export const DEFAULT_EXTRUDE_DEPTH = 10
export const DEFAULT_FILLET_RADIUS = 2
const PLANE_NAMES: Record<CadPlane, string> = { top: 'Top', front: 'Front', right: 'Right' }

export function createInitialCadState(): CadState {
  return {
    version: 1,
    mode: 'part',
    activeTool: 'select',
    activeSketch: null,
    extrudeDraft: null,
    filletDraft: null,
    chamferDraft: null,
    holeDraft: null,
    redoHoles: [],
    features: [],
    selection: null,
    camera: { orbitCount: 0, zoomCount: 0, panCount: 0, resetCount: 0 },
    lastAction: null,
    revision: 0,
  }
}

export const getSketch = (s: CadState) =>
  s.features.find((f): f is CadSketchFeature => f.type === 'sketch') ?? null
export const getExtrude = (s: CadState) =>
  s.features.find((f): f is CadExtrudeFeature => f.type === 'extrude') ?? null
export const getFillet = (s: CadState) =>
  s.features.find((f): f is CadFilletFeature => f.type === 'fillet') ?? null

export const getChamfer = (s: CadState) =>
  s.features.find((f): f is CadChamferFeature => f.type === 'chamfer') ?? null

/** Applies the sketch's constraints after a change, so the relations stay true. */
function enforce(rect: CadRectangle, constraints: readonly CadConstraint[], changed: 'width' | 'height' | null): CadRectangle {
  let r = rect
  if (constraints.includes('equal')) r = changed === 'height' ? { ...r, width: r.height } : { ...r, height: r.width }
  if (constraints.includes('centered')) r = { ...r, x: round(-r.width / 2, 0.01), y: round(-r.height / 2, 0.01) }
  return r
}

export const getHoles = (s: CadState) => s.features.filter((f): f is CadHoleFeature => f.type === 'hole')

const round = (value: number, step: number) => Math.round(value / step) * step

function validateLength(value: number, label: string, limits: { min: number; max: number }): string | null {
  if (!Number.isFinite(value)) return `${label} must be a number.`
  if (value < limits.min || value > limits.max) return `${label} must be between ${limits.min} and ${limits.max} mm.`
  return null
}

function maxFilletForPart(sketch: CadSketchFeature | null, extrude: CadExtrudeFeature | null): number {
  if (!sketch || !extrude) return CAD_LIMITS.filletRadius.max
  const shortest = Math.min(sketch.rectangle.width, sketch.rectangle.height, extrude.depth)
  return Math.min(CAD_LIMITS.filletRadius.max, Math.max(0.5, round(shortest / 2 - 0.1, 0.1)))
}

type HoleValues = { x: number; y: number; diameter: number; through: boolean; depth: number }

/** Geometry rules for one hole against the face it is cut into and the holes already there. */
export function validateHole(h: HoleValues, sketch: CadSketchFeature, extrude: CadExtrudeFeature, others: readonly CadHoleFeature[]): string | null {
  const L = CAD_LIMITS.hole
  const dErr = validateLength(h.diameter, 'Diameter', L.diameter)
  if (dErr) return dErr
  const r = h.diameter / 2
  const rect = sketch.rectangle
  const m = L.edgeMargin
  if (h.x - r < rect.x + m || h.x + r > rect.x + rect.width - m || h.y - r < rect.y + m || h.y + r > rect.y + rect.height - m) {
    return `The hole must sit fully inside the face, at least ${m} mm from every edge.`
  }
  if (!h.through) {
    const depErr = validateLength(h.depth, 'Depth', L.depth)
    if (depErr) return depErr
    if (h.depth >= extrude.depth) return `A blind hole must be shallower than the ${extrude.depth} mm thickness. Use Through all to cut all the way.`
  }
  for (const o of others) {
    if (Math.hypot(h.x - o.x, h.y - o.y) < r + o.diameter / 2 + L.spacing) return `Too close to ${o.name}. Keep holes at least ${L.spacing} mm apart.`
  }
  return null
}

const asHoleValues = (h: CadHoleFeature | NonNullable<CadState['holeDraft']>): HoleValues => ({ x: h.x, y: h.y, diameter: h.diameter, through: h.through, depth: h.depth })

export function applyCadAction(state: CadState, action: CadAction): CadState {
  const accept = (patch: Partial<CadState>, message?: string): CadState => ({
    ...state,
    ...patch,
    lastAction: { type: action.type, target: action.target, ok: true, ...(message ? { message } : {}) },
    revision: state.revision + 1,
  })
  const reject = (message: string): CadState => ({
    ...state,
    lastAction: { type: action.type, target: action.target, ok: false, message },
    revision: state.revision + 1,
  })

  const sketch = getSketch(state)
  const extrude = getExtrude(state)
  const fillet = getFillet(state)
  const chamfer = getChamfer(state)
  const holes = getHoles(state)
  const isCircle = sketch?.shape === 'circle'

  switch (action.type) {
    case 'select_tool': {
      switch (action.tool) {
        case 'sketch':
          if (state.mode === 'extrude' || state.mode === 'fillet' || state.mode === 'chamfer' || state.mode === 'hole') {
            return reject('Finish or cancel the current feature before starting a sketch.')
          }
          if (state.mode === 'sketch') return accept({ activeTool: state.activeSketch?.plane ? 'select' : 'sketch' })
          if (sketch) return reject('This practice part supports one sketch. Use Edit on Sketch 1 to change it.')
          return accept({
            mode: 'sketch',
            activeTool: 'sketch',
            activeSketch: { id: SKETCH_ID, plane: null, rectangle: null, restore: null },
            selection: null,
          })
        case 'circle':
          if (state.mode !== 'sketch' || !state.activeSketch) return reject('Start a sketch before using the Circle tool.')
          if (!state.activeSketch.plane) return reject('Select a sketch plane first.')
          return accept({ activeTool: 'circle' })
        case 'chamfer':
          if (state.mode === 'sketch') return reject('Finish the sketch before adding a chamfer.')
          if (state.mode === 'extrude' || state.mode === 'fillet' || state.mode === 'hole') return reject('Confirm or cancel the active feature first.')
          if (state.mode === 'chamfer') return accept({})
          if (!extrude) return reject('Extrude a 3D solid before adding a chamfer.')
          if (isCircle) return reject('Chamfers apply to the straight edges of a box. A cylinder has none here.')
          if (holes.length > 0 || fillet) return reject('This practice part takes one edge treatment: holes, a fillet or a chamfer. Undo or reset first.')
          if (chamfer) return reject('This practice part supports one chamfer.')
          return accept({
            mode: 'chamfer',
            activeTool: 'chamfer',
            chamferDraft: {
              edgeId: state.selection?.kind === 'edge' ? state.selection.id : null,
              distance: Math.min(DEFAULT_CHAMFER_DISTANCE, maxFilletForPart(sketch, extrude)),
            },
          })
        case 'rectangle':
          if (state.mode !== 'sketch' || !state.activeSketch) return reject('Start a sketch before using the Rectangle tool.')
          if (!state.activeSketch.plane) return reject('Select a sketch plane first.')
          return accept({ activeTool: 'rectangle' })
        case 'extrude':
          if (state.mode === 'sketch') return reject('Finish the sketch before extruding.')
          if (state.mode === 'fillet' || state.mode === 'chamfer' || state.mode === 'hole') return reject('Confirm or cancel the active feature first.')
          if (state.mode === 'extrude') return accept({})
          if (!sketch) return reject('Create and finish a sketch before extruding.')
          if (extrude) return reject('This practice part supports one extrude.')
          return accept({
            mode: 'extrude',
            activeTool: 'extrude',
            extrudeDraft: {
              profileId: state.selection?.kind === 'profile' ? state.selection.id : null,
              depth: DEFAULT_EXTRUDE_DEPTH,
            },
            selection: null,
          })
        case 'fillet':
          if (state.mode === 'sketch') return reject('Finish the sketch before adding a fillet.')
          if (state.mode === 'extrude' || state.mode === 'chamfer' || state.mode === 'hole') return reject('Confirm or cancel the active feature first.')
          if (state.mode === 'fillet') return accept({})
          if (!extrude) return reject('Extrude a 3D solid before adding a fillet.')
          if (isCircle) return reject('Fillets apply to the straight edges of a box. A cylinder has none here.')
          if (holes.length > 0 || chamfer) return reject('This practice part takes one edge treatment. Undo or reset first.')
          if (fillet) return reject('This practice part supports one fillet.')
          return accept({
            mode: 'fillet',
            activeTool: 'fillet',
            filletDraft: {
              edgeId: state.selection?.kind === 'edge' ? state.selection.id : null,
              radius: Math.min(DEFAULT_FILLET_RADIUS, maxFilletForPart(sketch, extrude)),
            },
          })
        case 'hole': {
          if (state.mode === 'hole') return accept({})
          if (state.mode !== 'part') return reject('Finish or cancel the current operation before cutting a hole.')
          if (!sketch || !extrude) return reject('Extrude a solid first. Holes are cut into its top face.')
          if (isCircle) return reject('Holes are cut into the flat top face of a box in this simulator.')
          if (fillet || chamfer) return reject('This practice part takes one edge treatment: holes, a fillet or a chamfer.')
          if (holes.length >= CAD_LIMITS.hole.maxCount) return reject(`This part supports up to ${CAD_LIMITS.hole.maxCount} holes.`)
          const d = Math.min(6, Math.max(CAD_LIMITS.hole.diameter.min, round(Math.min(sketch.rectangle.width, sketch.rectangle.height) / 2, 0.5)))
          return accept({
            mode: 'hole',
            activeTool: 'hole',
            selection: null,
            holeDraft: {
              x: round(sketch.rectangle.x + sketch.rectangle.width / 2, 0.01),
              y: round(sketch.rectangle.y + sketch.rectangle.height / 2, 0.01),
              diameter: d,
              through: true,
              depth: extrude.depth,
            },
          })
        }
        case 'select':
          if (state.mode === 'extrude' || state.mode === 'fillet' || state.mode === 'chamfer' || state.mode === 'hole') return reject('Confirm or cancel the active feature first.')
          return accept({ activeTool: 'select' })
      }
      return reject('Unsupported tool.')
    }

    case 'select_plane': {
      if (state.mode === 'sketch' && state.activeSketch) {
        if (state.activeSketch.rectangle) {
          return reject('The plane can’t change after drawing. Cancel the sketch to start over on another plane.')
        }
        return accept(
          { activeSketch: { ...state.activeSketch, plane: action.plane }, activeTool: 'sketch' },
          `Sketching on the ${PLANE_NAMES[action.plane]} plane.`,
        )
      }
      if (state.mode === 'extrude' || state.mode === 'fillet' || state.mode === 'chamfer') return reject('Finish or cancel the active feature first.')
      return accept({ selection: { kind: 'plane', id: action.plane } })
    }

    case 'draw_rectangle': {
      const active = state.activeSketch
      if (state.mode !== 'sketch' || !active?.plane) return reject('Start a sketch on a plane before drawing.')
      if (state.activeTool !== 'rectangle') return reject('Choose the Rectangle tool first.')
      const coords = [action.x1, action.y1, action.x2, action.y2]
      if (coords.some((c) => !Number.isFinite(c) || Math.abs(c) > CAD_LIMITS.sketchExtent)) {
        return reject('The rectangle must stay inside the drawing area.')
      }
      const [x1, y1, x2, y2] = coords.map((c) => round(c, 1))
      const width = Math.abs(x2 - x1)
      const height = Math.abs(y2 - y1)
      if (width < CAD_LIMITS.dimension.min || height < CAD_LIMITS.dimension.min) {
        return reject('Drag diagonally to draw a rectangle at least 1 mm on each side.')
      }
      const drawn: CadRectangle = { x: Math.min(x1, x2), y: Math.min(y1, y2), width, height }
      const rectangle = enforce(drawn, active.constraints ?? [], null)
      return accept({ activeSketch: { ...active, rectangle, shape: 'rectangle' } }, `Rectangle ${rectangle.width} × ${rectangle.height} mm drawn.`)
    }

    case 'draw_circle': {
      const active = state.activeSketch
      if (state.mode !== 'sketch' || !active?.plane) return reject('Start a sketch on a plane before drawing.')
      if (state.activeTool !== 'circle') return reject('Choose the Circle tool first.')
      if (![action.x, action.y].every((c) => Number.isFinite(c) && Math.abs(c) <= CAD_LIMITS.sketchExtent)) return reject('The circle must stay inside the drawing area.')
      const err = validateLength(action.diameter, 'Diameter', CAD_LIMITS.circleDiameter)
      if (err) return reject(err)
      const d = round(action.diameter, 0.01)
      const cx = round(action.x, 0.1)
      const cy = round(action.y, 0.1)
      const drawn: CadRectangle = { x: round(cx - d / 2, 0.01), y: round(cy - d / 2, 0.01), width: d, height: d }
      const constraints = (active.constraints ?? []).filter((c) => c === 'centered')
      return accept({ activeSketch: { ...active, rectangle: enforce(drawn, constraints, null), shape: 'circle', constraints } }, `Circle Ø${d} mm drawn.`)
    }

    case 'set_circle_diameter': {
      const active = state.activeSketch
      if (state.mode !== 'sketch' || !active?.rectangle || active.shape !== 'circle') return reject('Draw a circle before setting its diameter.')
      const err = validateLength(action.value, 'Diameter', CAD_LIMITS.circleDiameter)
      if (err) return reject(err)
      const d = round(action.value, 0.01)
      const cx = active.rectangle.x + active.rectangle.width / 2
      const cy = active.rectangle.y + active.rectangle.height / 2
      const grown: CadRectangle = { x: round(cx - d / 2, 0.01), y: round(cy - d / 2, 0.01), width: d, height: d }
      return accept({ activeSketch: { ...active, rectangle: enforce(grown, active.constraints ?? [], null) } }, `Diameter set to ${d} mm.`)
    }

    case 'apply_constraint': {
      const active = state.activeSketch
      if (state.mode !== 'sketch' || !active?.rectangle) return reject('Draw a shape before adding a constraint.')
      if (action.constraint === 'equal' && active.shape === 'circle') return reject('A circle has no sides to make equal.')
      const current = active.constraints ?? []
      if (current.includes(action.constraint)) return reject('That constraint is already applied.')
      const constraints = [...current, action.constraint]
      const rectangle = enforce(active.rectangle, constraints, null)
      return accept({ activeSketch: { ...active, rectangle, constraints } }, action.constraint === 'equal' ? 'Sides constrained equal.' : 'Sketch centred on the origin.')
    }

    case 'set_dimension': {
      const rect = state.activeSketch?.rectangle
      if (state.mode !== 'sketch' || !state.activeSketch || !rect) return reject('Draw a rectangle before setting dimensions.')
      if (state.activeSketch.shape === 'circle') return reject('This sketch is a circle. Set its diameter instead.')
      const label = action.dimension === 'width' ? 'Width' : 'Height'
      const error = validateLength(action.value, label, CAD_LIMITS.dimension)
      if (error) return reject(error)
      const value = round(action.value, 0.01)
      const resized = enforce({ ...rect, [action.dimension]: value }, state.activeSketch.constraints ?? [], action.dimension)
      return accept({ activeSketch: { ...state.activeSketch, rectangle: resized } }, `${label} set to ${value} mm.`)
    }

    case 'finish_sketch': {
      const active = state.activeSketch
      if (state.mode !== 'sketch' || !active) return reject('There is no sketch to finish.')
      if (!active.plane || !active.rectangle) return reject('Draw a rectangle before finishing the sketch.')
      const feature: CadSketchFeature = {
        id: active.id,
        type: 'sketch',
        name: 'Sketch 1',
        plane: active.plane,
        rectangle: active.rectangle,
        ...(active.shape ? { shape: active.shape } : {}),
        ...(active.constraints?.length ? { constraints: active.constraints } : {}),
      }
      return accept({ mode: 'part', activeTool: 'select', activeSketch: null, features: [...state.features, feature] }, 'Sketch finished.')
    }

    case 'cancel_sketch': {
      if (state.mode !== 'sketch' || !state.activeSketch) return reject('There is no sketch to cancel.')
      const { restore } = state.activeSketch
      return accept(
        { mode: 'part', activeTool: 'select', activeSketch: null, features: restore ? [restore, ...state.features] : state.features },
        restore ? 'Edit cancelled; Sketch 1 restored.' : 'Sketch cancelled.',
      )
    }

    case 'edit_sketch': {
      if (state.mode !== 'part') return reject('Finish the current operation before editing Sketch 1.')
      if (!sketch) return reject('There is no sketch to edit.')
      if (extrude) return reject('Sketch 1 is used by Extrude 1. Editing after extrusion isn’t supported in this simulator.')
      const activeSketch = { id: sketch.id, plane: sketch.plane, rectangle: sketch.rectangle, shape: sketch.shape, constraints: sketch.constraints, restore: sketch }
      return accept(
        { mode: 'sketch', activeTool: 'select', activeSketch, features: state.features.filter((f) => f.id !== sketch.id), selection: null },
        'Editing Sketch 1.',
      )
    }

    case 'select_profile': {
      if (!sketch) return reject('Finish a sketch to create a profile first.')
      if (state.mode === 'extrude' && state.extrudeDraft) {
        return accept({ extrudeDraft: { ...state.extrudeDraft, profileId: sketch.id } }, 'Profile selected.')
      }
      if (state.mode === 'part') return accept({ selection: { kind: 'profile', id: sketch.id } })
      return reject('Finish the sketch before selecting its profile.')
    }

    case 'set_extrude_depth': {
      if (state.mode !== 'extrude' || !state.extrudeDraft) return reject('Open the Extrude tool first.')
      const error = validateLength(action.value, 'Depth', CAD_LIMITS.extrudeDepth)
      if (error) return reject(error)
      const depth = round(action.value, 0.01)
      return accept({ extrudeDraft: { ...state.extrudeDraft, depth } }, `Depth set to ${depth} mm.`)
    }

    case 'confirm_extrude': {
      const draft = state.extrudeDraft
      if (state.mode !== 'extrude' || !draft) return reject('Open the Extrude tool first.')
      if (!draft.profileId || !sketch || draft.profileId !== sketch.id) return reject('Select the sketch profile to extrude.')
      const feature: CadExtrudeFeature = { id: EXTRUDE_ID, type: 'extrude', name: 'Extrude 1', profileId: sketch.id, depth: draft.depth }
      return accept(
        { mode: 'part', activeTool: 'select', extrudeDraft: null, features: [...state.features, feature] },
        `Extruded ${draft.depth} mm.`,
      )
    }

    case 'cancel_extrude': {
      if (state.mode !== 'extrude') return reject('There is no extrude to cancel.')
      return accept({ mode: 'part', activeTool: 'select', extrudeDraft: null }, 'Extrude cancelled.')
    }

    case 'select_edge': {
      if (!extrude) return reject('Extrude a 3D solid before selecting an edge.')
      if (state.mode === 'fillet' && state.filletDraft) {
        return accept({ filletDraft: { ...state.filletDraft, edgeId: action.edgeId }, selection: { kind: 'edge', id: action.edgeId } }, 'Edge selected for fillet.')
      }
      if (state.mode === 'chamfer' && state.chamferDraft) {
        return accept({ chamferDraft: { ...state.chamferDraft, edgeId: action.edgeId }, selection: { kind: 'edge', id: action.edgeId } }, 'Edge selected for chamfer.')
      }
      if (state.mode === 'part') {
        return accept({ selection: { kind: 'edge', id: action.edgeId } }, 'Edge selected.')
      }
      return reject('Finish the current operation before selecting an edge.')
    }

    case 'set_chamfer_distance': {
      if (state.mode !== 'chamfer' || !state.chamferDraft) return reject('Open the Chamfer tool first.')
      const maxD = maxFilletForPart(sketch, extrude)
      const error = validateLength(action.value, 'Distance', { min: CAD_LIMITS.chamferDistance.min, max: maxD })
      if (error) return reject(error)
      const distance = round(action.value, 0.1)
      return accept({ chamferDraft: { ...state.chamferDraft, distance } }, `Chamfer distance set to ${distance} mm.`)
    }

    case 'confirm_chamfer': {
      const draft = state.chamferDraft
      if (state.mode !== 'chamfer' || !draft) return reject('Open the Chamfer tool first.')
      if (!extrude) return reject('Extrude a 3D solid before adding a chamfer.')
      if (!draft.edgeId) return reject('Select an edge on the 3D solid to chamfer.')
      const maxD = maxFilletForPart(sketch, extrude)
      if (draft.distance > maxD) return reject(`Distance must be at most ${maxD} mm for this part.`)
      const feature: CadChamferFeature = { id: CHAMFER_ID, type: 'chamfer', name: 'Chamfer 1', edgeId: draft.edgeId, distance: draft.distance }
      return accept({ mode: 'part', activeTool: 'select', chamferDraft: null, selection: null, features: [...state.features, feature] }, `Chamfer ${draft.distance} mm applied.`)
    }

    case 'cancel_chamfer': {
      if (state.mode !== 'chamfer') return reject('There is no chamfer to cancel.')
      return accept({ mode: 'part', activeTool: 'select', chamferDraft: null }, 'Chamfer cancelled.')
    }

    case 'set_fillet_radius': {
      if (state.mode !== 'fillet' || !state.filletDraft) return reject('Open the Fillet tool first.')
      const maxRadius = maxFilletForPart(sketch, extrude)
      const error = validateLength(action.value, 'Radius', { min: CAD_LIMITS.filletRadius.min, max: maxRadius })
      if (error) return reject(error)
      const radius = round(action.value, 0.1)
      return accept({ filletDraft: { ...state.filletDraft, radius } }, `Fillet radius set to ${radius} mm.`)
    }

    case 'confirm_fillet': {
      const draft = state.filletDraft
      if (state.mode !== 'fillet' || !draft) return reject('Open the Fillet tool first.')
      if (!extrude) return reject('Extrude a 3D solid before adding a fillet.')
      if (!draft.edgeId) return reject('Select an edge on the 3D solid to fillet.')
      const maxRadius = maxFilletForPart(sketch, extrude)
      if (draft.radius > maxRadius) return reject(`Radius must be at most ${maxRadius} mm for this block.`)
      const feature: CadFilletFeature = { id: FILLET_ID, type: 'fillet', name: 'Fillet 1', edgeId: draft.edgeId, radius: draft.radius }
      return accept(
        { mode: 'part', activeTool: 'select', filletDraft: null, selection: null, features: [...state.features, feature] },
        `Fillet ${draft.radius} mm applied.`,
      )
    }

    case 'cancel_fillet': {
      if (state.mode !== 'fillet') return reject('There is no fillet to cancel.')
      return accept({ mode: 'part', activeTool: 'select', filletDraft: null }, 'Fillet cancelled.')
    }

    case 'place_hole': {
      if (state.mode !== 'hole' || !state.holeDraft) return reject('Open the Hole tool first.')
      if (![action.x, action.y].every(Number.isFinite)) return reject('Choose a point on the top face.')
      return accept({ holeDraft: { ...state.holeDraft, x: round(action.x, 0.5), y: round(action.y, 0.5) } }, 'Hole position set.')
    }

    case 'set_hole': {
      const draft = state.holeDraft
      if (state.mode !== 'hole' || !draft) return reject('Open the Hole tool first.')
      if (!Number.isFinite(action.value)) return reject('Enter a number.')
      if (action.field === 'depth' && draft.through) return reject('Turn off Through all to set a blind depth.')
      const value = round(action.value, 0.01)
      return accept({ holeDraft: { ...draft, [action.field]: value } }, `Hole ${action.field} set to ${value} mm.`)
    }

    case 'set_hole_through': {
      const draft = state.holeDraft
      if (state.mode !== 'hole' || !draft || !extrude) return reject('Open the Hole tool first.')
      return accept(
        { holeDraft: { ...draft, through: action.through, depth: action.through ? extrude.depth : round(extrude.depth / 2, 0.5) } },
        action.through ? 'Cutting all the way through.' : 'Cutting a blind hole.',
      )
    }

    case 'confirm_hole': {
      const draft = state.holeDraft
      if (state.mode !== 'hole' || !draft || !sketch || !extrude) return reject('Open the Hole tool first.')
      const values: HoleValues = { ...asHoleValues(draft), depth: draft.through ? extrude.depth : draft.depth }
      const error = validateHole(values, sketch, extrude, holes)
      if (error) return reject(error)
      const n = holes.length + 1
      const feature: CadHoleFeature = { id: `hole-${n}`, type: 'hole', name: `Hole ${n}`, ...values }
      return accept(
        { mode: 'part', activeTool: 'select', holeDraft: null, redoHoles: [], features: [...state.features, feature] },
        `${feature.name}: Ø${values.diameter} mm, ${values.through ? 'through' : `${values.depth} mm deep`}.`,
      )
    }

    case 'cancel_hole': {
      if (state.mode !== 'hole') return reject('There is no hole to cancel.')
      return accept({ mode: 'part', activeTool: 'select', holeDraft: null }, 'Hole cancelled.')
    }

    case 'undo': {
      if (state.mode !== 'part') return reject('Finish or cancel the current operation first.')
      const last = state.features[state.features.length - 1]
      if (!last || last.type !== 'hole') return reject('Undo removes the most recent hole. There is none to undo.')
      return accept({ features: state.features.slice(0, -1), redoHoles: [...state.redoHoles, last], selection: null }, `${last.name} undone.`)
    }

    case 'redo': {
      if (state.mode !== 'part') return reject('Finish or cancel the current operation first.')
      const next = state.redoHoles[state.redoHoles.length - 1]
      if (!next || !sketch || !extrude) return reject('There is nothing to redo.')
      const error = validateHole(asHoleValues(next), sketch, extrude, holes)
      if (error) return reject(error)
      return accept({ features: [...state.features, next], redoHoles: state.redoHoles.slice(0, -1) }, `${next.name} restored.`)
    }

    case 'select_object': {
      const sel = action.selection
      if (state.mode !== 'part') {
        return sel === null ? accept({}) : reject('Selection is available once the current sketch or feature is closed.')
      }
      if (sel?.kind === 'solid' && sel.id !== extrude?.id) return reject('That solid does not exist.')
      if (sel?.kind === 'profile' && sel.id !== sketch?.id) return reject('That profile does not exist.')
      if (sel?.kind === 'edge' && !extrude) return reject('That edge does not exist.')
      return accept({ selection: sel })
    }

    case 'camera': {
      const key = `${action.mode}Count` as const
      return accept({ camera: { ...state.camera, [key]: state.camera[key] + 1 } })
    }

    case 'reset_view':
      return accept({ camera: { ...state.camera, resetCount: state.camera.resetCount + 1 } })
  }
}

/** Flat, allowlisted view of the state for predicates and the tutor. */
export function cadFields(state: CadState): Record<string, string | number | boolean | null> {
  const sketch = getSketch(state)
  const extrude = getExtrude(state)
  const fillet = getFillet(state)
  const chamfer = getChamfer(state)
  const holes = getHoles(state)
  const rect = state.activeSketch?.rectangle ?? null
  const shape = state.activeSketch?.shape ?? (rect ? 'rectangle' : 'none')
  const near = (a: number, b: number) => Math.abs(a - b) < 0.005
  return {
    mode: state.mode,
    activeTool: state.activeTool,
    'sketch.active': state.activeSketch !== null,
    'sketch.plane': state.activeSketch?.plane ?? null,
    'sketch.hasRectangle': rect !== null,
    'sketch.width': rect?.width ?? null,
    'sketch.height': rect?.height ?? null,
    'sketch.shape': rect ? shape : 'none',
    'sketch.diameter': rect && shape === 'circle' ? rect.width : null,
    'sketch.hasEqual': state.activeSketch?.constraints?.includes('equal') ?? false,
    'sketch.hasCentered': state.activeSketch?.constraints?.includes('centered') ?? false,
    'sketch.constraintCount': state.activeSketch?.constraints?.length ?? 0,
    'sketch.isSquare': rect !== null && shape === 'rectangle' && near(rect.width, rect.height),
    'sketch.centered': rect !== null && near(rect.x + rect.width / 2, 0) && near(rect.y + rect.height / 2, 0),
    'profile.shape': sketch ? (sketch.shape ?? 'rectangle') : 'none',
    'profile.diameter': sketch?.shape === 'circle' ? sketch.rectangle.width : null,
    'profile.constraintCount': sketch?.constraints?.length ?? 0,
    'solid.shape': extrude ? (sketch?.shape === 'circle' ? 'cylinder' : 'box') : 'none',
    'solid.diameter': extrude && sketch?.shape === 'circle' ? sketch.rectangle.width : null,
    'chamfer.active': state.mode === 'chamfer',
    'chamfer.edgeSelected': state.chamferDraft?.edgeId != null,
    'chamfer.distance': state.chamferDraft?.distance ?? null,
    'chamfer.count': chamfer ? 1 : 0,
    'chamfer.appliedDistance': chamfer?.distance ?? null,
    'profile.count': sketch ? 1 : 0,
    'profile.plane': sketch?.plane ?? null,
    'profile.width': sketch?.rectangle.width ?? null,
    'profile.height': sketch?.rectangle.height ?? null,
    'extrude.active': state.mode === 'extrude',
    'extrude.profileSelected': state.extrudeDraft?.profileId != null,
    'extrude.depth': state.extrudeDraft?.depth ?? null,
    'solid.count': extrude ? 1 : 0,
    'solid.depth': extrude?.depth ?? null,
    'solid.width': extrude && sketch ? sketch.rectangle.width : null,
    'solid.height': extrude && sketch ? sketch.rectangle.height : null,
    'fillet.active': state.mode === 'fillet',
    'fillet.edgeSelected': state.filletDraft?.edgeId != null,
    'fillet.radius': state.filletDraft?.radius ?? null,
    'fillet.count': fillet ? 1 : 0,
    'fillet.appliedRadius': fillet?.radius ?? null,
    'hole.active': state.mode === 'hole',
    'hole.count': holes.length,
    'hole.throughCount': holes.filter((h) => h.through).length,
    'hole.blindCount': holes.filter((h) => !h.through).length,
    'hole.minDiameter': holes.length ? Math.min(...holes.map((h) => h.diameter)) : null,
    'hole.maxDiameter': holes.length ? Math.max(...holes.map((h) => h.diameter)) : null,
    'hole.undoCount': state.redoHoles.length,
    ...holeSlots(holes, sketch),
    'selection.kind': state.selection?.kind ?? 'none',
    'selection.id': state.selection?.id ?? null,
    'camera.orbitCount': state.camera.orbitCount,
    'camera.zoomCount': state.camera.zoomCount,
    'camera.panCount': state.camera.panCount,
  }
}

function holeSlots(holes: readonly CadHoleFeature[], sketch: CadSketchFeature | null): Record<string, string | number | boolean | null> {
  const out: Record<string, string | number | boolean | null> = {}
  for (let i = 1; i <= 6; i++) {
    const h = holes[i - 1]
    out[`hole${i}.x`] = h?.x ?? null
    out[`hole${i}.y`] = h?.y ?? null
    out[`hole${i}.u`] = h && sketch ? round(h.x - sketch.rectangle.x, 0.01) : null
    out[`hole${i}.v`] = h && sketch ? round(h.y - sketch.rectangle.y, 0.01) : null
    out[`hole${i}.diameter`] = h?.diameter ?? null
    out[`hole${i}.through`] = h ? h.through : null
    out[`hole${i}.depth`] = h?.depth ?? null
  }
  return out
}
