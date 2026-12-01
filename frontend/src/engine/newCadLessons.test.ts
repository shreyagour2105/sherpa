import { CAD_TARGET_IDS as T, parseAndCheckLesson, type CadAction, type CadState, type Lesson } from '@sherpa/shared'
import { describe, expect, it } from 'vitest'
import buildToSpec from '../../../content/lessons/cad-build-to-spec.json'
import editSketch from '../../../content/lessons/cad-edit-sketch.json'
import frontPlate from '../../../content/lessons/cad-front-plane-plate.json'
import { cadAdapter } from '../simulators/cad/cadAdapter'
import { createLessonEngine, currentStep, dispatchLessonAction, restartCurrentStep, type LessonEngineState } from './lessonEngine'

function load(raw: unknown): Lesson {
  const checked = parseAndCheckLesson(raw)
  if (!checked.ok) throw new Error(JSON.stringify(checked.issues))
  return checked.lesson
}

function player(raw: unknown) {
  let engine: LessonEngineState<CadState> = createLessonEngine(load(raw), cadAdapter)
  const act = (a: CadAction) => {
    engine = dispatchLessonAction(engine, cadAdapter, a)
    return engine
  }
  return {
    act,
    get engine() {
      return engine
    },
    step: () => currentStep(engine).id,
    restart: () => (engine = restartCurrentStep(engine)),
  }
}

const sketchOn = (p: ReturnType<typeof player>, plane: 'top' | 'front' | 'right') => {
  p.act({ type: 'select_tool', target: T.toolbarSketch, tool: 'sketch' })
  p.act({ type: 'select_plane', target: T.treePlaneTop.replace('top', plane) as never, plane })
}
const rectangle = (p: ReturnType<typeof player>, w: number, h: number) => {
  p.act({ type: 'select_tool', target: T.toolbarRectangle, tool: 'rectangle' })
  p.act({ type: 'draw_rectangle', target: T.propsPlaceRectangle, x1: -20, y1: -15, x2: 20, y2: 15 })
  p.act({ type: 'set_dimension', target: T.propsWidth, dimension: 'width', value: w })
  p.act({ type: 'set_dimension', target: T.propsHeight, dimension: 'height', value: h })
}
const extrude = (p: ReturnType<typeof player>, depth: number) => {
  p.act({ type: 'select_tool', target: T.toolbarExtrude, tool: 'extrude' })
  p.act({ type: 'select_profile', target: T.propsExtrudeProfile })
  p.act({ type: 'set_extrude_depth', target: T.propsDepth, value: depth })
  p.act({ type: 'confirm_extrude', target: T.propsExtrudeConfirm })
}

describe('cad-front-plane-plate', () => {
  it('explains a wrong plane, then completes on Front', () => {
    const p = player(frontPlate)
    sketchOn(p, 'top')
    expect(p.engine.mistakeFeedback).toMatch(/Top is horizontal/)
    p.act({ type: 'select_plane', target: T.treePlaneFront, plane: 'front' })
    expect(p.step()).toBe('draw-plate-profile')
    rectangle(p, 80, 50)
    p.act({ type: 'finish_sketch', target: T.toolbarFinishSketch })
    expect(p.step()).toBe('extrude-plate')
    extrude(p, 6)
    expect(p.engine.status).toBe('completed')
  })

  it('a wrong thickness can be recovered with Restart step', () => {
    const p = player(frontPlate)
    sketchOn(p, 'front')
    rectangle(p, 80, 50)
    p.act({ type: 'finish_sketch', target: T.toolbarFinishSketch })
    extrude(p, 20)
    expect(p.engine.status).toBe('in_progress')
    expect(p.engine.mistakeFeedback).toMatch(/different thickness/)
    p.restart()
    extrude(p, 6)
    expect(p.engine.status).toBe('completed')
  })
})

describe('cad-edit-sketch', () => {
  it('drafts, edits to 90 × 30 and extrudes 15 mm', () => {
    const p = player(editSketch)
    sketchOn(p, 'top')
    p.act({ type: 'select_tool', target: T.toolbarRectangle, tool: 'rectangle' })
    p.act({ type: 'draw_rectangle', target: T.propsPlaceRectangle, x1: -20, y1: -15, x2: 20, y2: 15 })
    p.act({ type: 'finish_sketch', target: T.toolbarFinishSketch })
    expect(p.step()).toBe('open-sketch-edit')
    p.act({ type: 'edit_sketch', target: T.treeSketchEdit })
    expect(p.step()).toBe('apply-new-width')
    p.act({ type: 'set_dimension', target: T.propsWidth, dimension: 'width', value: 90 })
    p.act({ type: 'finish_sketch', target: T.toolbarFinishSketch })
    expect(p.step()).toBe('extrude-corrected')
    extrude(p, 15)
    expect(p.engine.status).toBe('completed')
  })

  it('cancelling the edit restores the old size and says so', () => {
    const p = player(editSketch)
    sketchOn(p, 'top')
    p.act({ type: 'select_tool', target: T.toolbarRectangle, tool: 'rectangle' })
    p.act({ type: 'draw_rectangle', target: T.propsPlaceRectangle, x1: -20, y1: -15, x2: 20, y2: 15 })
    p.act({ type: 'finish_sketch', target: T.toolbarFinishSketch })
    p.act({ type: 'edit_sketch', target: T.treeSketchEdit })
    p.act({ type: 'set_dimension', target: T.propsWidth, dimension: 'width', value: 90 })
    p.act({ type: 'cancel_sketch', target: T.toolbarCancelSketch })
    expect(p.step()).toBe('apply-new-width')
    expect(p.engine.mistakeFeedback).toMatch(/isn't 90 × 30/)
  })
})

describe('cad-build-to-spec', () => {
  it('builds the plate and completes when the solid is selected', () => {
    const p = player(buildToSpec)
    sketchOn(p, 'top')
    rectangle(p, 120, 80)
    p.act({ type: 'finish_sketch', target: T.toolbarFinishSketch })
    expect(p.step()).toBe('spec-thickness')
    extrude(p, 25)
    expect(p.step()).toBe('inspect-part')
    p.act({ type: 'select_object', target: T.treeExtrude, selection: { kind: 'solid', id: 'extrude-1' } })
    expect(p.engine.status).toBe('completed')
  })

  it('also completes by clicking the solid in the viewport', () => {
    const p = player(buildToSpec)
    sketchOn(p, 'top')
    rectangle(p, 120, 80)
    p.act({ type: 'finish_sketch', target: T.toolbarFinishSketch })
    extrude(p, 25)
    const solidId = p.engine.simState.features.find((f) => f.type === 'extrude')!.id
    p.act({ type: 'select_object', target: T.viewportSolid, selection: { kind: 'solid', id: solidId } })
    expect(p.engine.status).toBe('completed')
  })
})
