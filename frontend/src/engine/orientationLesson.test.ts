import { CAD_TARGET_IDS, parseAndCheckLesson } from '@sherpa/shared'
import { describe, expect, it } from 'vitest'
import lessonRaw from '../../../content/lessons/cad-orientation.json'
import { cadAdapter } from '../simulators/cad/cadAdapter'
import { createLessonEngine, currentStep, dispatchLessonAction } from './lessonEngine'

/** Regression: the orientation lesson could not get past "Reset the view". */
describe('cad-orientation lesson end to end (engine level)', () => {
  it('completes with orbit, pan, zoom, reset view and selecting the Top plane', () => {
    const checked = parseAndCheckLesson(lessonRaw)
    if (!checked.ok) throw new Error('lesson invalid')
    let engine = createLessonEngine(checked.lesson, cadAdapter)
    const viewport = CAD_TARGET_IDS.viewport

    for (const mode of ['orbit', 'pan', 'zoom'] as const) {
      engine = dispatchLessonAction(engine, cadAdapter, { type: 'camera', target: viewport, mode })
    }
    expect(currentStep(engine).id).toBe('reset-view')

    engine = dispatchLessonAction(engine, cadAdapter, { type: 'reset_view', target: CAD_TARGET_IDS.toolbarResetView })
    expect(currentStep(engine).id).toBe('meet-the-planes')

    engine = dispatchLessonAction(engine, cadAdapter, {
      type: 'select_object',
      target: CAD_TARGET_IDS.treePlaneTop,
      selection: { kind: 'plane', id: 'top' },
    })
    expect(engine.status).toBe('completed')
  })

  it('still ignores neutral controls that the step did not ask for', () => {
    const checked = parseAndCheckLesson(lessonRaw)
    if (!checked.ok) throw new Error('lesson invalid')
    let engine = createLessonEngine(checked.lesson, cadAdapter)
    engine = dispatchLessonAction(engine, cadAdapter, { type: 'reset_view', target: CAD_TARGET_IDS.toolbarResetView })
    expect(currentStep(engine).id).toBe('orbit-view')
    expect(engine.incorrectAttempts).toBe(0)
    expect(engine.recordedActions).toEqual([])
  })
})
