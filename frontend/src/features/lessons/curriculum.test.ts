import { CAD_TARGET_IDS, type CadAction } from '@sherpa/shared'
import { describe, expect, it } from 'vitest'
import { createLessonEngine, dispatchLessonAction, resetLessonEngine } from '../../engine/lessonEngine'
import { cadAdapter } from '../../simulators/cad/cadAdapter'
import { findCourse } from '../catalogue/courses'
import { findLesson } from './lessonRegistry'

const ids = CAD_TARGET_IDS

function runSteps(lessonId: string, actions: CadAction[]) {
  const found = findLesson(lessonId)
  expect(found.kind).toBe('reviewed')
  if (found.kind !== 'reviewed') throw new Error(`Lesson ${lessonId} missing`)

  let engine = resetLessonEngine(createLessonEngine(found.lesson, cadAdapter), cadAdapter)
  for (const action of actions) {
    engine = dispatchLessonAction(engine, cadAdapter, action)
  }
  expect(engine.status).toBe('completed')
}

describe('3D CAD Fundamentals curriculum', () => {
  it('exposes 4 modules, 11 interactive lessons, 2 independent CAD projects and no upcoming placeholders', () => {
    const course = findCourse('cad-fundamentals')
    expect(course).toBeDefined()
    expect(course?.status).toBe('available')
    expect(course?.curriculum).toHaveLength(4)

    const items = course?.curriculum?.flatMap((m) => m.items) ?? []
    const available = items.filter((i) => i.status === 'available')
    const upcoming = items.filter((i) => i.status === 'upcoming')

    expect(available).toHaveLength(13)
    expect(available.filter((i) => i.assessmentId)).toHaveLength(2)
    expect(upcoming).toHaveLength(0)
    expect(course?.lessonIds).toHaveLength(11)
  })

  it('completes cad-sketch-circles end-to-end', () => {
    runSteps('cad-sketch-circles', [
      { type: 'select_tool', target: ids.toolbarSketch, tool: 'sketch' },
      { type: 'select_plane', target: ids.treePlaneTop, plane: 'top' },
      { type: 'select_tool', target: ids.toolbarCircle, tool: 'circle' },
      { type: 'draw_circle', target: ids.propsPlaceCircle, x: 0, y: 0, diameter: 30 },
      { type: 'set_circle_diameter', target: ids.propsDiameter, value: 24 },
      { type: 'finish_sketch', target: ids.toolbarFinishSketch },
      { type: 'select_tool', target: ids.toolbarExtrude, tool: 'extrude' },
      { type: 'select_profile', target: ids.viewportProfile },
      { type: 'set_extrude_depth', target: ids.propsDepth, value: 15 },
      { type: 'confirm_extrude', target: ids.propsExtrudeConfirm },
    ])
  })

  it('completes cad-sketch-constraints end-to-end', () => {
    runSteps('cad-sketch-constraints', [
      { type: 'select_tool', target: ids.toolbarSketch, tool: 'sketch' },
      { type: 'select_plane', target: ids.treePlaneTop, plane: 'top' },
      { type: 'select_tool', target: ids.toolbarRectangle, tool: 'rectangle' },
      { type: 'draw_rectangle', target: ids.viewport, x1: 5, y1: 5, x2: 45, y2: 30 },
      { type: 'apply_constraint', target: ids.propsConstraintEqual, constraint: 'equal' },
      { type: 'set_dimension', target: ids.propsWidth, dimension: 'width', value: 36 },
      { type: 'apply_constraint', target: ids.propsConstraintCentered, constraint: 'centered' },
      { type: 'finish_sketch', target: ids.toolbarFinishSketch },
      { type: 'select_tool', target: ids.toolbarExtrude, tool: 'extrude' },
      { type: 'select_profile', target: ids.viewportProfile },
      { type: 'set_extrude_depth', target: ids.propsDepth, value: 12 },
      { type: 'confirm_extrude', target: ids.propsExtrudeConfirm },
    ])
  })

  it('completes cad-chamfers end-to-end', () => {
    runSteps('cad-chamfers', [
      { type: 'select_tool', target: ids.toolbarSketch, tool: 'sketch' },
      { type: 'select_plane', target: ids.treePlaneTop, plane: 'top' },
      { type: 'select_tool', target: ids.toolbarRectangle, tool: 'rectangle' },
      { type: 'draw_rectangle', target: ids.viewport, x1: -20, y1: -15, x2: 20, y2: 15 },
      { type: 'finish_sketch', target: ids.toolbarFinishSketch },
      { type: 'select_tool', target: ids.toolbarExtrude, tool: 'extrude' },
      { type: 'select_profile', target: ids.viewportProfile },
      { type: 'set_extrude_depth', target: ids.propsDepth, value: 12 },
      { type: 'confirm_extrude', target: ids.propsExtrudeConfirm },
      { type: 'select_tool', target: ids.toolbarChamfer, tool: 'chamfer' },
      { type: 'select_edge', target: ids.viewportEdge, edgeId: 'edge-top-front' },
      { type: 'set_chamfer_distance', target: ids.propsChamferDistance, value: 3 },
      { type: 'confirm_chamfer', target: ids.propsChamferConfirm },
    ])
  })

  it('completes cad-orientation end-to-end', () => {
    runSteps('cad-orientation', [
      { type: 'camera', target: ids.viewport, mode: 'orbit' },
      { type: 'camera', target: ids.viewport, mode: 'pan' },
      { type: 'camera', target: ids.viewport, mode: 'zoom' },
      { type: 'reset_view', target: ids.toolbarResetView },
      { type: 'select_plane', target: ids.viewportPlaneTop, plane: 'top' },
    ])
  })

  it('completes cad-camera-controls end-to-end', () => {
    runSteps('cad-camera-controls', [
      { type: 'camera', target: ids.viewport, mode: 'orbit' },
      { type: 'camera', target: ids.viewport, mode: 'pan' },
      { type: 'camera', target: ids.viewport, mode: 'zoom' },
      { type: 'reset_view', target: ids.toolbarResetView },
    ])
  })

  it('completes cad-sketch-planes end-to-end', () => {
    runSteps('cad-sketch-planes', [
      { type: 'select_plane', target: ids.viewportPlaneTop, plane: 'top' },
      { type: 'select_plane', target: ids.viewportPlaneFront, plane: 'front' },
      { type: 'select_plane', target: ids.viewportPlaneRight, plane: 'right' },
      { type: 'select_tool', target: ids.toolbarSketch, tool: 'sketch' },
      { type: 'select_plane', target: ids.viewportPlaneFront, plane: 'front' },
    ])
  })

  it('completes cad-sketch-extrude end-to-end', () => {
    runSteps('cad-sketch-extrude', [
      { type: 'select_tool', target: ids.toolbarSketch, tool: 'sketch' },
      { type: 'select_plane', target: ids.viewportPlaneTop, plane: 'top' },
      { type: 'select_tool', target: ids.toolbarRectangle, tool: 'rectangle' },
      { type: 'draw_rectangle', target: ids.viewport, x1: -10, y1: -10, x2: 10, y2: 10 },
      { type: 'set_dimension', target: ids.propsWidth, dimension: 'width', value: 60 },
      { type: 'set_dimension', target: ids.propsHeight, dimension: 'height', value: 40 },
      { type: 'finish_sketch', target: ids.toolbarFinishSketch },
      { type: 'select_tool', target: ids.toolbarExtrude, tool: 'extrude' },
      { type: 'select_profile', target: ids.viewportProfile },
      { type: 'set_extrude_depth', target: ids.propsDepth, value: 20 },
      { type: 'confirm_extrude', target: ids.propsExtrudeConfirm },
      { type: 'select_edge', target: ids.viewportEdge, edgeId: 'edge-top-front' },
      { type: 'select_tool', target: ids.toolbarFillet, tool: 'fillet' },
      { type: 'set_fillet_radius', target: ids.propsFilletRadius, value: 3 },
      { type: 'confirm_fillet', target: ids.propsFilletConfirm },
      { type: 'camera', target: ids.viewport, mode: 'orbit' },
    ])
  })

  it('completes cad-extrusion-solids end-to-end', () => {
    runSteps('cad-extrusion-solids', [
      { type: 'select_tool', target: ids.toolbarSketch, tool: 'sketch' },
      { type: 'select_plane', target: ids.viewportPlaneFront, plane: 'front' },
      { type: 'select_tool', target: ids.toolbarRectangle, tool: 'rectangle' },
      { type: 'draw_rectangle', target: ids.viewport, x1: -10, y1: -10, x2: 10, y2: 10 },
      { type: 'set_dimension', target: ids.propsWidth, dimension: 'width', value: 50 },
      { type: 'set_dimension', target: ids.propsHeight, dimension: 'height', value: 30 },
      { type: 'finish_sketch', target: ids.toolbarFinishSketch },
      { type: 'select_tool', target: ids.toolbarExtrude, tool: 'extrude' },
      { type: 'select_profile', target: ids.viewportProfile },
      { type: 'set_extrude_depth', target: ids.propsDepth, value: 15 },
      { type: 'confirm_extrude', target: ids.propsExtrudeConfirm },
    ])
  })

  it('completes cad-fillets-edges end-to-end', () => {
    runSteps('cad-fillets-edges', [
      { type: 'select_tool', target: ids.toolbarSketch, tool: 'sketch' },
      { type: 'select_plane', target: ids.viewportPlaneTop, plane: 'top' },
      { type: 'select_tool', target: ids.toolbarRectangle, tool: 'rectangle' },
      { type: 'draw_rectangle', target: ids.viewport, x1: -10, y1: -10, x2: 10, y2: 10 },
      { type: 'set_dimension', target: ids.propsWidth, dimension: 'width', value: 40 },
      { type: 'set_dimension', target: ids.propsHeight, dimension: 'height', value: 40 },
      { type: 'finish_sketch', target: ids.toolbarFinishSketch },
      { type: 'select_tool', target: ids.toolbarExtrude, tool: 'extrude' },
      { type: 'select_profile', target: ids.viewportProfile },
      { type: 'set_extrude_depth', target: ids.propsDepth, value: 20 },
      { type: 'confirm_extrude', target: ids.propsExtrudeConfirm },
      { type: 'select_edge', target: ids.viewportEdge, edgeId: 'edge-top-front' },
      { type: 'select_tool', target: ids.toolbarFillet, tool: 'fillet' },
      { type: 'set_fillet_radius', target: ids.propsFilletRadius, value: 4 },
      { type: 'confirm_fillet', target: ids.propsFilletConfirm },
    ])
  })

  it('completes cad-holes-cutouts end-to-end', () => {
    runSteps('cad-holes-cutouts', [
      { type: 'select_tool', target: ids.toolbarSketch, tool: 'sketch' },
      { type: 'select_plane', target: ids.viewportPlaneTop, plane: 'top' },
      { type: 'select_tool', target: ids.toolbarRectangle, tool: 'rectangle' },
      { type: 'draw_rectangle', target: ids.viewport, x1: -10, y1: -10, x2: 10, y2: 10 },
      { type: 'set_dimension', target: ids.propsWidth, dimension: 'width', value: 60 },
      { type: 'set_dimension', target: ids.propsHeight, dimension: 'height', value: 40 },
      { type: 'finish_sketch', target: ids.toolbarFinishSketch },
      { type: 'select_tool', target: ids.toolbarExtrude, tool: 'extrude' },
      { type: 'select_profile', target: ids.viewportProfile },
      { type: 'set_extrude_depth', target: ids.propsDepth, value: 10 },
      { type: 'confirm_extrude', target: ids.propsExtrudeConfirm },
      { type: 'select_tool', target: ids.toolbarHole, tool: 'hole' },
      { type: 'set_hole', target: ids.propsHoleDiameter, field: 'diameter', value: 8 },
      { type: 'confirm_hole', target: ids.propsHoleConfirm },
      { type: 'select_tool', target: ids.toolbarHole, tool: 'hole' },
      { type: 'set_hole', target: ids.propsHoleX, field: 'x', value: 40 },
      { type: 'set_hole', target: ids.propsHoleDiameter, field: 'diameter', value: 5 },
      { type: 'set_hole_through', target: ids.propsHoleThrough, through: false },
      { type: 'set_hole', target: ids.propsHoleDepth, field: 'depth', value: 4 },
      { type: 'confirm_hole', target: ids.propsHoleConfirm },
    ])
  })

  it('completes cad-mounting-bracket end-to-end', () => {
    runSteps('cad-mounting-bracket', [
      { type: 'select_tool', target: ids.toolbarSketch, tool: 'sketch' },
      { type: 'select_plane', target: ids.viewportPlaneTop, plane: 'top' },
      { type: 'select_tool', target: ids.toolbarRectangle, tool: 'rectangle' },
      { type: 'draw_rectangle', target: ids.viewport, x1: -10, y1: -10, x2: 10, y2: 10 },
      { type: 'set_dimension', target: ids.propsWidth, dimension: 'width', value: 80 },
      { type: 'set_dimension', target: ids.propsHeight, dimension: 'height', value: 50 },
      { type: 'finish_sketch', target: ids.toolbarFinishSketch },
      { type: 'select_tool', target: ids.toolbarExtrude, tool: 'extrude' },
      { type: 'select_profile', target: ids.viewportProfile },
      { type: 'set_extrude_depth', target: ids.propsDepth, value: 12 },
      { type: 'confirm_extrude', target: ids.propsExtrudeConfirm },
      { type: 'select_edge', target: ids.viewportEdge, edgeId: 'edge-top-front' },
      { type: 'select_tool', target: ids.toolbarFillet, tool: 'fillet' },
      { type: 'set_fillet_radius', target: ids.propsFilletRadius, value: 4 },
      { type: 'confirm_fillet', target: ids.propsFilletConfirm },
    ])
  })
})
