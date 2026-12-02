import { z } from 'zod'
import type { SimulatorCapabilities, TargetSpec } from '../capabilities'

/**
 * Contract for the Sherpa CAD practice simulator ("onshape-sim").
 * An original, simplified browser simulator inspired by parametric CAD
 * workflows. It is not affiliated with, embedded in, or controlling Onshape.
 */

export const CAD_PLANES = ['top', 'front', 'right'] as const
export const CadPlaneSchema = z.enum(CAD_PLANES)
export type CadPlane = z.infer<typeof CadPlaneSchema>

export const CAD_MODES = ['part', 'sketch', 'extrude', 'fillet', 'chamfer', 'hole'] as const
export const CAD_TOOLS = ['select', 'sketch', 'rectangle', 'circle', 'extrude', 'fillet', 'chamfer', 'hole'] as const
export const CadToolSchema = z.enum(CAD_TOOLS)
export type CadTool = z.infer<typeof CadToolSchema>

export const CAD_EDGE_IDS = ['edge-top-front', 'edge-top-back', 'edge-top-left', 'edge-top-right'] as const
export const CadEdgeIdSchema = z.enum(CAD_EDGE_IDS)
export type CadEdgeId = z.infer<typeof CadEdgeIdSchema>

/** Millimetre limits enforced by the simulator. */
export const CAD_LIMITS = {
  dimension: { min: 1, max: 500 },
  extrudeDepth: { min: 1, max: 500 },
  filletRadius: { min: 0.5, max: 50 },
  chamferDistance: { min: 0.5, max: 50 },
  circleDiameter: { min: 1, max: 500 },
  /** Drawing area half-extent on any sketch plane. */
  sketchExtent: 250,
  /** Circle sketched on the top face and cut through the solid. */
  hole: { diameter: { min: 1, max: 100 }, depth: { min: 0.5, max: 500 }, maxCount: 6, edgeMargin: 1, spacing: 1 },
} as const

const mm = z.number().finite()

/** Axis-aligned rectangle in sketch-plane coordinates (millimetres). */
export const CadRectangleSchema = z
  .object({ x: mm, y: mm, width: mm.positive(), height: mm.positive() })
  .strict()
export type CadRectangle = z.infer<typeof CadRectangleSchema>

export const CAD_CONSTRAINTS = ['equal', 'centered'] as const
export const CadConstraintSchema = z.enum(CAD_CONSTRAINTS)
export type CadConstraint = z.infer<typeof CadConstraintSchema>

/**
 * A sketch profile is a rectangle, or a circle stored as its bounding square (so extrusion, volume and
 * face checks work on the same numbers). `constraints` are relations the sketch keeps true as it changes.
 */
export const CadSketchFeatureSchema = z
  .object({
    id: z.string().max(32),
    type: z.literal('sketch'),
    name: z.string().max(40),
    plane: CadPlaneSchema,
    rectangle: CadRectangleSchema,
    shape: z.enum(['rectangle', 'circle']).optional(),
    constraints: z.array(CadConstraintSchema).max(2).optional(),
  })
  .strict()
export const CadExtrudeFeatureSchema = z
  .object({ id: z.string().max(32), type: z.literal('extrude'), name: z.string().max(40), profileId: z.string().max(32), depth: mm.positive() })
  .strict()
export const CadChamferFeatureSchema = z
  .object({ id: z.string().max(32), type: z.literal('chamfer'), name: z.string().max(40), edgeId: CadEdgeIdSchema, distance: mm.positive() })
  .strict()
export const CadFilletFeatureSchema = z
  .object({ id: z.string().max(32), type: z.literal('fillet'), name: z.string().max(40), edgeId: CadEdgeIdSchema, radius: mm.positive() })
  .strict()
/**
 * A circle sketched on the top face of the solid and removed with Extrude Cut. (x, y) is the circle centre
 * in the sketch plane's coordinates; `through` cuts the whole thickness, otherwise `depth` is the blind depth.
 */
export const CadHoleFeatureSchema = z
  .object({ id: z.string().max(32), type: z.literal('hole'), name: z.string().max(40), x: mm, y: mm, diameter: mm.positive(), through: z.boolean(), depth: mm.positive() })
  .strict()
export const CadFeatureSchema = z.discriminatedUnion('type', [
  CadSketchFeatureSchema,
  CadExtrudeFeatureSchema,
  CadFilletFeatureSchema,
  CadChamferFeatureSchema,
  CadHoleFeatureSchema,
])
export type CadSketchFeature = z.infer<typeof CadSketchFeatureSchema>
export type CadExtrudeFeature = z.infer<typeof CadExtrudeFeatureSchema>
export type CadFilletFeature = z.infer<typeof CadFilletFeatureSchema>
export type CadChamferFeature = z.infer<typeof CadChamferFeatureSchema>
export type CadHoleFeature = z.infer<typeof CadHoleFeatureSchema>
export type CadFeature = z.infer<typeof CadFeatureSchema>

export const CadSelectionSchema = z.union([
  z.null(),
  z.object({ kind: z.literal('plane'), id: CadPlaneSchema }).strict(),
  z.object({ kind: z.literal('profile'), id: z.string().max(32) }).strict(),
  z.object({ kind: z.literal('solid'), id: z.string().max(32) }).strict(),
  z.object({ kind: z.literal('edge'), id: CadEdgeIdSchema }).strict(),
])
export type CadSelection = z.infer<typeof CadSelectionSchema>

export const CadActionResultSchema = z
  .object({ type: z.string().max(48), target: z.string().max(80), ok: z.boolean(), message: z.string().max(280).optional() })
  .strict()
export type CadActionResult = z.infer<typeof CadActionResultSchema>

export const CadStateSchema = z
  .object({
    version: z.literal(1),
    mode: z.enum(CAD_MODES),
    activeTool: CadToolSchema,
    /** Sketch currently being edited (mode === 'sketch'). */
    activeSketch: z
      .object({
        id: z.string().max(32),
        plane: CadPlaneSchema.nullable(),
        rectangle: CadRectangleSchema.nullable(),
        shape: z.enum(['rectangle', 'circle']).optional(),
        constraints: z.array(CadConstraintSchema).max(2).optional(),
        /** Original feature when editing an existing sketch; restored on cancel. */
        restore: CadSketchFeatureSchema.nullable(),
      })
      .strict()
      .nullable(),
    /** Extrude dialog draft (mode === 'extrude'). */
    extrudeDraft: z.object({ profileId: z.string().max(32).nullable(), depth: mm.positive() }).strict().nullable(),
    /** Fillet dialog draft (mode === 'fillet'). */
    filletDraft: z.object({ edgeId: CadEdgeIdSchema.nullable(), radius: mm.positive() }).strict().nullable(),
    /** Chamfer dialog draft (mode === 'chamfer'). */
    chamferDraft: z.object({ edgeId: CadEdgeIdSchema.nullable(), distance: mm.positive() }).strict().nullable().default(null),
    /** Hole dialog draft (mode === 'hole'). */
    holeDraft: z.object({ x: mm, y: mm, diameter: mm.positive(), through: z.boolean(), depth: mm.positive() }).strict().nullable().default(null),
    /** Holes removed with Undo, newest last, available to Redo until a new hole is made. */
    redoHoles: z.array(CadHoleFeatureSchema).max(6).default([]),
    features: z.array(CadFeatureSchema).max(12),
    selection: CadSelectionSchema,
    camera: z
      .object({
        orbitCount: z.number().int().min(0),
        zoomCount: z.number().int().min(0),
        panCount: z.number().int().min(0),
        resetCount: z.number().int().min(0),
      })
      .strict(),
    lastAction: CadActionResultSchema.nullable(),
    revision: z.number().int().min(0),
  })
  .strict()
export type CadState = z.infer<typeof CadStateSchema>

export const CAD_TARGET_IDS = {
  toolbarSketch: 'cad.toolbar.sketch',
  toolbarRectangle: 'cad.toolbar.rectangle',
  toolbarFinishSketch: 'cad.toolbar.finish-sketch',
  toolbarCancelSketch: 'cad.toolbar.cancel-sketch',
  toolbarExtrude: 'cad.toolbar.extrude',
  toolbarFillet: 'cad.toolbar.fillet',
  toolbarChamfer: 'cad.toolbar.chamfer',
  toolbarCircle: 'cad.toolbar.circle',
  treeChamfer: 'cad.tree.chamfer',
  propsPlaceCircle: 'cad.props.place-circle',
  propsDiameter: 'cad.props.diameter',
  propsConstraintEqual: 'cad.props.constraint-equal',
  propsConstraintCentered: 'cad.props.constraint-centered',
  propsChamferDistance: 'cad.props.chamfer-distance',
  propsChamferConfirm: 'cad.props.chamfer-confirm',
  propsChamferCancel: 'cad.props.chamfer-cancel',
  toolbarResetView: 'cad.toolbar.reset-view',
  treePlaneTop: 'cad.tree.plane.top',
  treePlaneFront: 'cad.tree.plane.front',
  treePlaneRight: 'cad.tree.plane.right',
  treeSketch: 'cad.tree.sketch',
  treeSketchEdit: 'cad.tree.sketch.edit',
  treeExtrude: 'cad.tree.extrude',
  treeFillet: 'cad.tree.fillet',
  viewport: 'cad.viewport',
  viewportPlaneTop: 'cad.viewport.plane.top',
  viewportPlaneFront: 'cad.viewport.plane.front',
  viewportPlaneRight: 'cad.viewport.plane.right',
  viewportProfile: 'cad.viewport.profile',
  viewportSolid: 'cad.viewport.solid',
  viewportEdge: 'cad.viewport.edge',
  propsWidth: 'cad.props.width',
  propsHeight: 'cad.props.height',
  propsPlaceRectangle: 'cad.props.place-rectangle',
  propsDepth: 'cad.props.depth',
  propsExtrudeProfile: 'cad.props.extrude-profile',
  propsExtrudeConfirm: 'cad.props.extrude-confirm',
  propsExtrudeCancel: 'cad.props.extrude-cancel',
  propsFilletEdge: 'cad.props.fillet-edge',
  propsFilletRadius: 'cad.props.fillet-radius',
  propsFilletConfirm: 'cad.props.fillet-confirm',
  propsFilletCancel: 'cad.props.fillet-cancel',
  toolbarHole: 'cad.toolbar.hole',
  toolbarUndo: 'cad.toolbar.undo',
  toolbarRedo: 'cad.toolbar.redo',
  treeHole: 'cad.tree.hole',
  propsHoleX: 'cad.props.hole-x',
  propsHoleY: 'cad.props.hole-y',
  propsHoleDiameter: 'cad.props.hole-diameter',
  propsHoleDepth: 'cad.props.hole-depth',
  propsHoleThrough: 'cad.props.hole-through',
  propsHoleConfirm: 'cad.props.hole-confirm',
  propsHoleCancel: 'cad.props.hole-cancel',
} as const
export type CadTargetId = (typeof CAD_TARGET_IDS)[keyof typeof CAD_TARGET_IDS]

export const CadTargetIdSchema = z.enum(Object.values(CAD_TARGET_IDS) as [CadTargetId, ...CadTargetId[]])

const t = (id: CadTargetId, label: string, kind: TargetSpec['kind'], ghostActions: TargetSpec['ghostActions']): TargetSpec => ({
  id,
  label,
  kind,
  ghostActions,
})

const ids = CAD_TARGET_IDS
const cadTargets: TargetSpec[] = [
  t(ids.toolbarSketch, 'Sketch tool', 'dom', ['click', 'point']),
  t(ids.toolbarRectangle, 'Rectangle tool', 'dom', ['click', 'point']),
  t(ids.toolbarFinishSketch, 'Finish sketch', 'dom', ['click', 'point']),
  t(ids.toolbarCancelSketch, 'Cancel sketch', 'dom', ['click', 'point']),
  t(ids.toolbarExtrude, 'Extrude tool', 'dom', ['click', 'point']),
  t(ids.toolbarFillet, 'Fillet tool', 'dom', ['click', 'point']),
  t(ids.toolbarChamfer, 'Chamfer tool', 'dom', ['click', 'point']),
  t(ids.toolbarCircle, 'Circle tool', 'dom', ['click', 'point']),
  t(ids.treeChamfer, 'Chamfer 1 (feature tree)', 'dom', ['click', 'point']),
  t(ids.propsPlaceCircle, 'Place circle', 'dom', ['click', 'point']),
  t(ids.propsDiameter, 'Circle diameter', 'dom', ['type', 'point']),
  t(ids.propsConstraintEqual, 'Equal sides constraint', 'dom', ['click', 'point']),
  t(ids.propsConstraintCentered, 'Centred on origin constraint', 'dom', ['click', 'point']),
  t(ids.propsChamferDistance, 'Chamfer distance', 'dom', ['type', 'point']),
  t(ids.propsChamferConfirm, 'Confirm chamfer', 'dom', ['click', 'point']),
  t(ids.propsChamferCancel, 'Cancel chamfer', 'dom', ['click', 'point']),
  t(ids.toolbarResetView, 'Reset view', 'dom', ['click', 'point']),
  t(ids.treePlaneTop, 'Top plane (feature tree)', 'dom', ['click', 'point']),
  t(ids.treePlaneFront, 'Front plane (feature tree)', 'dom', ['click', 'point']),
  t(ids.treePlaneRight, 'Right plane (feature tree)', 'dom', ['click', 'point']),
  t(ids.treeSketch, 'Sketch 1 (feature tree)', 'dom', ['click', 'point']),
  t(ids.treeSketchEdit, 'Edit Sketch 1', 'dom', ['click', 'point']),
  t(ids.treeExtrude, 'Extrude 1 (feature tree)', 'dom', ['click', 'point']),
  t(ids.treeFillet, 'Fillet 1 (feature tree)', 'dom', ['click', 'point']),
  t(ids.viewport, '3D viewport', 'dom', ['point', 'drag', 'click']),
  t(ids.viewportPlaneTop, 'Top plane', 'scene', ['click', 'point']),
  t(ids.viewportPlaneFront, 'Front plane', 'scene', ['click', 'point']),
  t(ids.viewportPlaneRight, 'Right plane', 'scene', ['click', 'point']),
  t(ids.viewportProfile, 'Sketch profile', 'scene', ['click', 'point']),
  t(ids.viewportSolid, 'Solid body', 'scene', ['click', 'point']),
  t(ids.viewportEdge, 'Solid edge', 'scene', ['click', 'point']),
  t(ids.propsWidth, 'Width dimension', 'dom', ['type', 'point']),
  t(ids.propsHeight, 'Height dimension', 'dom', ['type', 'point']),
  t(ids.propsPlaceRectangle, 'Place rectangle at origin', 'dom', ['click', 'point']),
  t(ids.propsDepth, 'Extrude depth', 'dom', ['type', 'point']),
  t(ids.propsExtrudeProfile, 'Extrude profile field', 'dom', ['click', 'point']),
  t(ids.propsExtrudeConfirm, 'Confirm extrude', 'dom', ['click', 'point']),
  t(ids.propsExtrudeCancel, 'Cancel extrude', 'dom', ['click', 'point']),
  t(ids.propsFilletEdge, 'Fillet edge field', 'dom', ['click', 'point']),
  t(ids.propsFilletRadius, 'Fillet radius', 'dom', ['type', 'point']),
  t(ids.propsFilletConfirm, 'Confirm fillet', 'dom', ['click', 'point']),
  t(ids.propsFilletCancel, 'Cancel fillet', 'dom', ['click', 'point']),
  t(ids.toolbarHole, 'Hole tool', 'dom', ['click', 'point']),
  t(ids.toolbarUndo, 'Undo last hole', 'dom', ['click', 'point']),
  t(ids.toolbarRedo, 'Redo hole', 'dom', ['click', 'point']),
  t(ids.treeHole, 'Hole (feature tree)', 'dom', ['click', 'point']),
  t(ids.propsHoleX, 'Hole position X', 'dom', ['type', 'point']),
  t(ids.propsHoleY, 'Hole position Y', 'dom', ['type', 'point']),
  t(ids.propsHoleDiameter, 'Hole diameter', 'dom', ['type', 'point']),
  t(ids.propsHoleDepth, 'Hole depth', 'dom', ['type', 'point']),
  t(ids.propsHoleThrough, 'Through all', 'dom', ['click', 'point']),
  t(ids.propsHoleConfirm, 'Confirm hole', 'dom', ['click', 'point']),
  t(ids.propsHoleCancel, 'Cancel hole', 'dom', ['click', 'point']),
]

export const CAD_ACTION_TYPES = [
  'select_tool',
  'select_plane',
  'draw_rectangle',
  'set_dimension',
  'finish_sketch',
  'cancel_sketch',
  'edit_sketch',
  'select_profile',
  'set_extrude_depth',
  'confirm_extrude',
  'cancel_extrude',
  'select_edge',
  'set_fillet_radius',
  'confirm_fillet',
  'cancel_fillet',
  'draw_circle',
  'set_circle_diameter',
  'apply_constraint',
  'set_chamfer_distance',
  'confirm_chamfer',
  'cancel_chamfer',
  'place_hole',
  'set_hole',
  'set_hole_through',
  'confirm_hole',
  'cancel_hole',
  'undo',
  'redo',
  'select_object',
  'camera',
  'reset_view',
] as const

const target = CadTargetIdSchema
export const CadActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('select_tool'), target, tool: CadToolSchema }).strict(),
  z.object({ type: z.literal('select_plane'), target, plane: CadPlaneSchema }).strict(),
  z.object({ type: z.literal('draw_rectangle'), target, x1: mm, y1: mm, x2: mm, y2: mm }).strict(),
  z.object({ type: z.literal('set_dimension'), target, dimension: z.enum(['width', 'height']), value: z.number() }).strict(),
  z.object({ type: z.literal('finish_sketch'), target }).strict(),
  z.object({ type: z.literal('cancel_sketch'), target }).strict(),
  z.object({ type: z.literal('edit_sketch'), target }).strict(),
  z.object({ type: z.literal('select_profile'), target }).strict(),
  z.object({ type: z.literal('set_extrude_depth'), target, value: z.number() }).strict(),
  z.object({ type: z.literal('confirm_extrude'), target }).strict(),
  z.object({ type: z.literal('cancel_extrude'), target }).strict(),
  z.object({ type: z.literal('select_edge'), target, edgeId: CadEdgeIdSchema }).strict(),
  z.object({ type: z.literal('set_fillet_radius'), target, value: z.number() }).strict(),
  z.object({ type: z.literal('confirm_fillet'), target }).strict(),
  z.object({ type: z.literal('cancel_fillet'), target }).strict(),
  z.object({ type: z.literal('draw_circle'), target, x: mm, y: mm, diameter: z.number() }).strict(),
  z.object({ type: z.literal('set_circle_diameter'), target, value: z.number() }).strict(),
  z.object({ type: z.literal('apply_constraint'), target, constraint: CadConstraintSchema }).strict(),
  z.object({ type: z.literal('set_chamfer_distance'), target, value: z.number() }).strict(),
  z.object({ type: z.literal('confirm_chamfer'), target }).strict(),
  z.object({ type: z.literal('cancel_chamfer'), target }).strict(),
  z.object({ type: z.literal('place_hole'), target, x: mm, y: mm }).strict(),
  z.object({ type: z.literal('set_hole'), target, field: z.enum(['x', 'y', 'diameter', 'depth']), value: z.number() }).strict(),
  z.object({ type: z.literal('set_hole_through'), target, through: z.boolean() }).strict(),
  z.object({ type: z.literal('confirm_hole'), target }).strict(),
  z.object({ type: z.literal('cancel_hole'), target }).strict(),
  z.object({ type: z.literal('undo'), target }).strict(),
  z.object({ type: z.literal('redo'), target }).strict(),
  z.object({ type: z.literal('select_object'), target, selection: CadSelectionSchema }).strict(),
  z.object({ type: z.literal('camera'), target, mode: z.enum(['orbit', 'zoom', 'pan']) }).strict(),
  z.object({ type: z.literal('reset_view'), target }).strict(),
])
export type CadAction = z.infer<typeof CadActionSchema>

const planeEnum = { type: 'enum', values: CAD_PLANES, nullable: true } as const
const dim = (description: string) => ({ type: 'number', min: 0, max: 10_000, nullable: true, description }) as const

export const CAD_CAPABILITIES: SimulatorCapabilities = {
  id: 'onshape-sim',
  label: '3D CAD practice simulator',
  status: 'available',
  targets: cadTargets,
  neutralTargets: [ids.viewport, ids.toolbarResetView, ids.viewportSolid],
  actions: CAD_ACTION_TYPES,
  fields: {
    mode: { type: 'enum', values: CAD_MODES, description: 'Workspace mode' },
    activeTool: { type: 'enum', values: CAD_TOOLS, description: 'Active tool' },
    'sketch.active': { type: 'boolean', description: 'A sketch is being edited' },
    'sketch.plane': { ...planeEnum, description: 'Plane of the sketch being edited' },
    'sketch.hasRectangle': { type: 'boolean', description: 'The active sketch contains a rectangle' },
    'sketch.width': dim('Width of the active sketch rectangle in mm'),
    'sketch.height': dim('Height of the active sketch rectangle in mm'),
    'profile.count': { type: 'number', min: 0, max: 8, description: 'Finished sketch profiles' },
    'profile.plane': { ...planeEnum, description: 'Plane of the finished profile' },
    'profile.width': dim('Width of the finished profile in mm'),
    'profile.height': dim('Height of the finished profile in mm'),
    'extrude.active': { type: 'boolean', description: 'Extrude dialog is open' },
    'extrude.profileSelected': { type: 'boolean', description: 'A profile is selected in the extrude dialog' },
    'extrude.depth': dim('Draft extrude depth in mm'),
    'solid.count': { type: 'number', min: 0, max: 8, description: 'Solid bodies in the part' },
    'solid.depth': dim('Extrude depth of the solid in mm'),
    'solid.width': dim('Width of the solid in mm'),
    'solid.height': dim('Height of the solid in mm'),
    'fillet.active': { type: 'boolean', description: 'Fillet dialog is open' },
    'fillet.edgeSelected': { type: 'boolean', description: 'An edge is selected in the fillet dialog' },
    'fillet.radius': dim('Draft fillet radius in mm'),
    'fillet.count': { type: 'number', min: 0, max: 8, description: 'Fillet features in the part' },
    'fillet.appliedRadius': dim('Applied fillet radius in mm'),
    'sketch.shape': { type: 'enum', values: ['none', 'rectangle', 'circle'], description: 'Shape in the active sketch' },
    'sketch.diameter': dim('Diameter of the active sketch circle in mm'),
    'sketch.constraintCount': { type: 'number', min: 0, max: 2, description: 'Constraints applied to the active sketch' },
    'sketch.hasEqual': { type: 'boolean', description: 'The Equal sides constraint is applied' },
    'sketch.hasCentered': { type: 'boolean', description: 'The Centred constraint is applied' },
    'sketch.isSquare': { type: 'boolean', description: 'The sketch rectangle has equal sides' },
    'sketch.centered': { type: 'boolean', description: 'The sketch is centred on the origin' },
    'profile.shape': { type: 'enum', values: ['none', 'rectangle', 'circle'], description: 'Shape of the finished profile' },
    'profile.diameter': dim('Diameter of the finished circle profile in mm'),
    'profile.constraintCount': { type: 'number', min: 0, max: 2, description: 'Constraints on the finished profile' },
    'solid.shape': { type: 'enum', values: ['none', 'box', 'cylinder'], description: 'Shape of the solid' },
    'solid.diameter': dim('Diameter of a cylindrical solid in mm'),
    'chamfer.active': { type: 'boolean', description: 'Chamfer dialog is open' },
    'chamfer.edgeSelected': { type: 'boolean', description: 'An edge is selected in the chamfer dialog' },
    'chamfer.distance': dim('Draft chamfer distance in mm'),
    'chamfer.count': { type: 'number', min: 0, max: 8, description: 'Chamfer features in the part' },
    'chamfer.appliedDistance': dim('Applied chamfer distance in mm'),
    'hole.active': { type: 'boolean', description: 'Hole dialog is open' },
    'hole.count': { type: 'number', min: 0, max: 12, description: 'Holes cut in the part' },
    'hole.throughCount': { type: 'number', min: 0, max: 12, description: 'Through holes' },
    'hole.blindCount': { type: 'number', min: 0, max: 12, description: 'Blind holes' },
    'hole.minDiameter': dim('Smallest hole diameter in mm'),
    'hole.maxDiameter': dim('Largest hole diameter in mm'),
    'hole.undoCount': { type: 'number', min: 0, max: 12, description: 'Holes available to redo' },
    'hole1.x': { type: 'number', min: -10_000, max: 10_000, nullable: true, description: 'Hole 1 centre X in mm' },
    'hole1.y': { type: 'number', min: -10_000, max: 10_000, nullable: true, description: 'Hole 1 centre Y in mm' },
    'hole1.u': dim('Hole 1 centre measured from the left edge of the face, in mm'),
    'hole1.v': dim('Hole 1 centre measured from the bottom edge of the face, in mm'),
    'hole1.diameter': dim('Hole 1 diameter in mm'),
    'hole1.through': { type: 'boolean', description: 'Hole 1 goes all the way through' },
    'hole1.depth': dim('Hole 1 cut depth in mm'),
    'hole2.x': { type: 'number', min: -10_000, max: 10_000, nullable: true, description: 'Hole 2 centre X in mm' },
    'hole2.y': { type: 'number', min: -10_000, max: 10_000, nullable: true, description: 'Hole 2 centre Y in mm' },
    'hole2.u': dim('Hole 2 centre measured from the left edge of the face, in mm'),
    'hole2.v': dim('Hole 2 centre measured from the bottom edge of the face, in mm'),
    'hole2.diameter': dim('Hole 2 diameter in mm'),
    'hole2.through': { type: 'boolean', description: 'Hole 2 goes all the way through' },
    'hole2.depth': dim('Hole 2 cut depth in mm'),
    'hole3.x': { type: 'number', min: -10_000, max: 10_000, nullable: true, description: 'Hole 3 centre X in mm' },
    'hole3.y': { type: 'number', min: -10_000, max: 10_000, nullable: true, description: 'Hole 3 centre Y in mm' },
    'hole3.u': dim('Hole 3 centre measured from the left edge of the face, in mm'),
    'hole3.v': dim('Hole 3 centre measured from the bottom edge of the face, in mm'),
    'hole3.diameter': dim('Hole 3 diameter in mm'),
    'hole3.through': { type: 'boolean', description: 'Hole 3 goes all the way through' },
    'hole3.depth': dim('Hole 3 cut depth in mm'),
    'hole4.x': { type: 'number', min: -10_000, max: 10_000, nullable: true, description: 'Hole 4 centre X in mm' },
    'hole4.y': { type: 'number', min: -10_000, max: 10_000, nullable: true, description: 'Hole 4 centre Y in mm' },
    'hole4.u': dim('Hole 4 centre measured from the left edge of the face, in mm'),
    'hole4.v': dim('Hole 4 centre measured from the bottom edge of the face, in mm'),
    'hole5.x': { type: 'number', min: -10_000, max: 10_000, nullable: true, description: 'Hole 5 centre X in mm' },
    'hole5.y': { type: 'number', min: -10_000, max: 10_000, nullable: true, description: 'Hole 5 centre Y in mm' },
    'hole5.u': dim('Hole 5 centre measured from the left edge of the face, in mm'),
    'hole5.v': dim('Hole 5 centre measured from the bottom edge of the face, in mm'),
    'hole5.diameter': dim('Hole 5 diameter in mm'),
    'hole5.through': { type: 'boolean', description: 'Hole 5 goes all the way through' },
    'hole5.depth': dim('Hole 5 cut depth in mm'),
    'hole6.x': { type: 'number', min: -10_000, max: 10_000, nullable: true, description: 'Hole 6 centre X in mm' },
    'hole6.y': { type: 'number', min: -10_000, max: 10_000, nullable: true, description: 'Hole 6 centre Y in mm' },
    'hole6.u': dim('Hole 6 centre measured from the left edge of the face, in mm'),
    'hole6.v': dim('Hole 6 centre measured from the bottom edge of the face, in mm'),
    'hole6.diameter': dim('Hole 6 diameter in mm'),
    'hole6.through': { type: 'boolean', description: 'Hole 6 goes all the way through' },
    'hole6.depth': dim('Hole 6 cut depth in mm'),
    'hole4.diameter': dim('Hole 4 diameter in mm'),
    'hole4.through': { type: 'boolean', description: 'Hole 4 goes all the way through' },
    'hole4.depth': dim('Hole 4 cut depth in mm'),
    'selection.kind': { type: 'enum', values: ['none', 'plane', 'profile', 'solid', 'edge'], description: 'Selected object kind' },
    'selection.id': { type: 'string', maxLength: 32, nullable: true, description: 'Selected object id' },
    'camera.orbitCount': { type: 'number', min: 0, max: 1e6, description: 'Orbit gestures performed' },
    'camera.zoomCount': { type: 'number', min: 0, max: 1e6, description: 'Zoom gestures performed' },
    'camera.panCount': { type: 'number', min: 0, max: 1e6, description: 'Pan gestures performed' },
  },
}
