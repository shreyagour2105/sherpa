import { CAD_TARGET_IDS, parseAndCheckLesson } from '@sherpa/shared'
import { describe, expect, it } from 'vitest'
import heroLessonRaw from '../../../content/lessons/cad-sketch-extrude.json'
import { cadAdapter } from '../simulators/cad/cadAdapter'
import {
  buildTutorContext,
  createLessonEngine,
  currentStep,
  dispatchLessonAction,
  resetLessonEngine,
  restartCurrentStep,
  triggerGhostReplay,
} from './lessonEngine'
import { loadLessonProgress } from './progressStorage'

const ids = CAD_TARGET_IDS

function getHeroLesson() {
  const checked = parseAndCheckLesson(heroLessonRaw)
  if (!checked.ok) throw new Error(`Invalid hero lesson: ${checked.issues.map((i) => i.message).join(', ')}`)
  return checked.lesson
}

describe('lessonEngine', () => {
  it('advances through all 9 CAD hero steps and persists progress', () => {
    const lesson = getHeroLesson()
    expect(lesson.steps).toHaveLength(9)
    let engine = resetLessonEngine(createLessonEngine(lesson, cadAdapter), cadAdapter)

    // Step 1: Activate Sketch
    expect(currentStep(engine).id).toBe('activate-sketch')
    engine = dispatchLessonAction(engine, cadAdapter, { type: 'select_tool', target: ids.toolbarSketch, tool: 'sketch' })
    expect(currentStep(engine).id).toBe('select-sketch-plane')

    // Step 2: Select Top plane
    engine = dispatchLessonAction(engine, cadAdapter, { type: 'select_plane', target: ids.viewportPlaneTop, plane: 'top' })
    expect(currentStep(engine).id).toBe('draw-rectangle')

    // Step 3: Draw rectangle
    engine = dispatchLessonAction(engine, cadAdapter, { type: 'select_tool', target: ids.toolbarRectangle, tool: 'rectangle' })
    engine = dispatchLessonAction(engine, cadAdapter, {
      type: 'draw_rectangle',
      target: ids.viewport,
      x1: -10,
      y1: -10,
      x2: 20,
      y2: 20,
    })
    expect(currentStep(engine).id).toBe('apply-dimensions')

    // Step 4: Dimension 60 x 40 mm
    engine = dispatchLessonAction(engine, cadAdapter, {
      type: 'set_dimension',
      target: ids.propsWidth,
      dimension: 'width',
      value: 60,
    })
    engine = dispatchLessonAction(engine, cadAdapter, {
      type: 'set_dimension',
      target: ids.propsHeight,
      dimension: 'height',
      value: 40,
    })
    expect(currentStep(engine).id).toBe('finish-sketch')

    // Step 5: Finish sketch
    engine = dispatchLessonAction(engine, cadAdapter, { type: 'finish_sketch', target: ids.toolbarFinishSketch })
    expect(currentStep(engine).id).toBe('extrude-solid')

    // Step 6: Extrude 20 mm
    engine = dispatchLessonAction(engine, cadAdapter, { type: 'select_tool', target: ids.toolbarExtrude, tool: 'extrude' })
    engine = dispatchLessonAction(engine, cadAdapter, { type: 'select_profile', target: ids.viewportProfile })
    engine = dispatchLessonAction(engine, cadAdapter, { type: 'set_extrude_depth', target: ids.propsDepth, value: 20 })
    engine = dispatchLessonAction(engine, cadAdapter, { type: 'confirm_extrude', target: ids.propsExtrudeConfirm })
    expect(currentStep(engine).id).toBe('select-edge')

    // Step 7: Select an edge
    engine = dispatchLessonAction(engine, cadAdapter, { type: 'select_edge', target: ids.viewportEdge, edgeId: 'edge-top-front' })
    expect(currentStep(engine).id).toBe('apply-fillet')

    // Step 8: Apply 3 mm fillet
    engine = dispatchLessonAction(engine, cadAdapter, { type: 'select_tool', target: ids.toolbarFillet, tool: 'fillet' })
    engine = dispatchLessonAction(engine, cadAdapter, { type: 'set_fillet_radius', target: ids.propsFilletRadius, value: 3 })
    engine = dispatchLessonAction(engine, cadAdapter, { type: 'confirm_fillet', target: ids.propsFilletConfirm })
    expect(currentStep(engine).id).toBe('inspect-part')

    // Step 9: Inspect finished part (orbit)
    engine = dispatchLessonAction(engine, cadAdapter, { type: 'camera', target: ids.viewport, mode: 'orbit' })

    expect(engine.status).toBe('completed')
    expect(engine.completedStepIds).toHaveLength(9)

    const saved = loadLessonProgress(lesson.id)
    expect(saved?.status).toBe('completed')
    expect(saved?.completedStepIds).toHaveLength(9)

    const ctx = buildTutorContext(engine, cadAdapter)
    expect(ctx.lessonStatus).toBe('completed')
    expect(ctx.simulatorState['solid.depth']).toBe(20)
    expect(ctx.simulatorState['fillet.appliedRadius']).toBe(3)
  })

  it('detects mistakes, rejects off-target controls, and reveals hint after 2 attempts', () => {
    const lesson = getHeroLesson()
    let engine = createLessonEngine(lesson, cadAdapter)

    // Off-target click in step 1 (clicking Extrude)
    engine = dispatchLessonAction(engine, cadAdapter, { type: 'select_tool', target: ids.toolbarExtrude, tool: 'extrude' })
    expect(engine.incorrectAttempts).toBe(1)
    expect(engine.hintVisible).toBe(false)

    // Advance to step 2 (select-sketch-plane), then pick wrong plane (front)
    engine = dispatchLessonAction(engine, cadAdapter, { type: 'select_tool', target: ids.toolbarSketch, tool: 'sketch' })
    expect(currentStep(engine).id).toBe('select-sketch-plane')
    engine = dispatchLessonAction(engine, cadAdapter, { type: 'select_plane', target: ids.viewportPlaneFront, plane: 'front' })
    expect(engine.stepIndex).toBe(1)
    expect(engine.mistakeFeedback).toContain('vertical')

    // Another wrong plane (right) -> reveals hint
    engine = dispatchLessonAction(engine, cadAdapter, { type: 'select_plane', target: ids.viewportPlaneRight, plane: 'right' })
    expect(engine.hintVisible).toBe(true)
  })

  it('replays ghost without advancing and restarts step from snapshot', () => {
    const lesson = getHeroLesson()
    let engine = createLessonEngine(lesson, cadAdapter)

    const beforeSim = engine.simState
    engine = triggerGhostReplay(engine)
    expect(engine.ghostDemoVersion).toBe(2)
    expect(engine.stepIndex).toBe(0)
    expect(engine.simState).toBe(beforeSim)

    // Complete steps 1 & 2
    engine = dispatchLessonAction(engine, cadAdapter, { type: 'select_tool', target: ids.toolbarSketch, tool: 'sketch' })
    engine = dispatchLessonAction(engine, cadAdapter, { type: 'select_plane', target: ids.viewportPlaneTop, plane: 'top' })
    expect(currentStep(engine).id).toBe('draw-rectangle')

    engine = dispatchLessonAction(engine, cadAdapter, { type: 'select_tool', target: ids.toolbarRectangle, tool: 'rectangle' })
    expect(engine.simState.activeTool).toBe('rectangle')

    engine = restartCurrentStep(engine)
    expect(currentStep(engine).id).toBe('draw-rectangle')
    expect(engine.simState.activeSketch?.plane).toBe('top')
    expect(engine.simState.activeTool).toBe('sketch')
  })
})
