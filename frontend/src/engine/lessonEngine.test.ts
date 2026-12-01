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
  it('advances through all 3 CAD steps and persists progress', () => {
    const lesson = getHeroLesson()
    let engine = resetLessonEngine(createLessonEngine(lesson, cadAdapter), cadAdapter)

    expect(currentStep(engine).id).toBe('start-sketch-top')

    // Step 1: Sketch + Top plane
    engine = dispatchLessonAction(engine, cadAdapter, { type: 'select_tool', target: ids.toolbarSketch, tool: 'sketch' })
    expect(engine.stepIndex).toBe(0)
    engine = dispatchLessonAction(engine, cadAdapter, { type: 'select_plane', target: ids.viewportPlaneTop, plane: 'top' })
    expect(engine.stepIndex).toBe(1)
    expect(currentStep(engine).id).toBe('draw-rectangle')
    expect(engine.completedStepIds).toEqual(['start-sketch-top'])

    // Step 2: Rectangle + 60x40 + Finish
    engine = dispatchLessonAction(engine, cadAdapter, { type: 'select_tool', target: ids.toolbarRectangle, tool: 'rectangle' })
    engine = dispatchLessonAction(engine, cadAdapter, {
      type: 'draw_rectangle',
      target: ids.viewport,
      x1: -10,
      y1: -10,
      x2: 20,
      y2: 20,
    })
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
    engine = dispatchLessonAction(engine, cadAdapter, { type: 'finish_sketch', target: ids.toolbarFinishSketch })
    expect(engine.stepIndex).toBe(2)
    expect(currentStep(engine).id).toBe('extrude-block')

    // Step 3: Extrude + select profile + 20mm + Confirm
    engine = dispatchLessonAction(engine, cadAdapter, { type: 'select_tool', target: ids.toolbarExtrude, tool: 'extrude' })
    engine = dispatchLessonAction(engine, cadAdapter, { type: 'select_profile', target: ids.viewportProfile })
    engine = dispatchLessonAction(engine, cadAdapter, { type: 'set_extrude_depth', target: ids.propsDepth, value: 20 })
    engine = dispatchLessonAction(engine, cadAdapter, { type: 'confirm_extrude', target: ids.propsExtrudeConfirm })

    expect(engine.status).toBe('completed')
    expect(engine.completedStepIds).toEqual(['start-sketch-top', 'draw-rectangle', 'extrude-block'])

    const saved = loadLessonProgress(lesson.id)
    expect(saved?.status).toBe('completed')
    expect(saved?.completedStepIds).toHaveLength(3)

    const ctx = buildTutorContext(engine, cadAdapter)
    expect(ctx.lessonStatus).toBe('completed')
    expect(ctx.simulatorState['solid.depth']).toBe(20)
  })

  it('detects mistakes, rejects off-target controls, and reveals hint after 2 attempts', () => {
    const lesson = getHeroLesson()
    let engine = createLessonEngine(lesson, cadAdapter)

    // Off-target click in step 1 (clicking Extrude)
    engine = dispatchLessonAction(engine, cadAdapter, { type: 'select_tool', target: ids.toolbarExtrude, tool: 'extrude' })
    expect(engine.incorrectAttempts).toBe(1)
    expect(engine.hintVisible).toBe(false)

    // Start sketch, then pick wrong plane (front) -> triggers mistake rule & reveals hint
    engine = dispatchLessonAction(engine, cadAdapter, { type: 'select_tool', target: ids.toolbarSketch, tool: 'sketch' })
    engine = dispatchLessonAction(engine, cadAdapter, { type: 'select_plane', target: ids.viewportPlaneFront, plane: 'front' })
    expect(engine.stepIndex).toBe(0)
    expect(engine.mistakeFeedback).toContain('vertical')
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

    // Complete step 1
    engine = dispatchLessonAction(engine, cadAdapter, { type: 'select_tool', target: ids.toolbarSketch, tool: 'sketch' })
    engine = dispatchLessonAction(engine, cadAdapter, { type: 'select_plane', target: ids.viewportPlaneTop, plane: 'top' })
    expect(engine.stepIndex).toBe(1)

    // Make partial progress in step 2, then restart step 2
    engine = dispatchLessonAction(engine, cadAdapter, { type: 'select_tool', target: ids.toolbarRectangle, tool: 'rectangle' })
    expect(engine.simState.activeTool).toBe('rectangle')

    engine = restartCurrentStep(engine)
    expect(engine.stepIndex).toBe(1)
    expect(engine.simState.activeSketch?.plane).toBe('top')
    expect(engine.simState.activeTool).toBe('sketch')
  })
})
