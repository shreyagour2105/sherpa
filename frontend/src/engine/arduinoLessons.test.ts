import { ARDUINO_TARGET_IDS, parseAndCheckLesson, type ArduinoAction } from '@sherpa/shared'
import { describe, expect, it } from 'vitest'
import { findLesson } from '../features/lessons/lessonRegistry'
import { arduinoAdapter } from '../simulators/arduino/arduinoAdapter'
import { createLessonEngine, currentStep, dispatchLessonAction } from './lessonEngine'

const ARDUINO_LESSON_IDS = [
  'arduino-blink',
  'arduino-button-input',
  'arduino-analog-serial',
  'arduino-pwm-brightness',
  'arduino-traffic-state-machine',
] as const

const targets = ARDUINO_TARGET_IDS

const ACTIONS: Record<(typeof ARDUINO_LESSON_IDS)[number], ArduinoAction[]> = {
  'arduino-blink': [
    { type: 'select_example', target: targets.exampleBlink, example: 'blink' },
    { type: 'upload_sketch', target: targets.toolbarUpload },
    { type: 'step_loop', target: targets.toolbarStepLoop },
    { type: 'step_loop', target: targets.toolbarStepLoop },
  ],
  'arduino-button-input': [
    { type: 'select_example', target: targets.exampleButton, example: 'button' },
    { type: 'upload_sketch', target: targets.toolbarUpload },
    { type: 'toggle_button', target: targets.button },
    { type: 'toggle_button', target: targets.button },
  ],
  'arduino-analog-serial': [
    { type: 'select_example', target: targets.exampleAnalog, example: 'analog' },
    { type: 'upload_sketch', target: targets.toolbarUpload },
    { type: 'toggle_serial', target: targets.serialToggle },
    { type: 'adjust_potentiometer', target: targets.potIncrease, delta: 128 },
    { type: 'read_serial', target: targets.serialRead },
  ],
  'arduino-pwm-brightness': [
    { type: 'select_example', target: targets.examplePwm, example: 'pwm' },
    { type: 'upload_sketch', target: targets.toolbarUpload },
    { type: 'adjust_pwm', target: targets.pwmIncrease, delta: 64 },
    { type: 'adjust_pwm', target: targets.pwmIncrease, delta: 64 },
    { type: 'adjust_pwm', target: targets.pwmDecrease, delta: -64 },
  ],
  'arduino-traffic-state-machine': [
    { type: 'select_example', target: targets.exampleTraffic, example: 'traffic' },
    { type: 'upload_sketch', target: targets.toolbarUpload },
    { type: 'advance_traffic', target: targets.trafficNext },
    { type: 'advance_traffic', target: targets.trafficNext },
    { type: 'advance_traffic', target: targets.trafficNext },
  ],
}

describe('Arduino lessons & adapter integration', () => {
  it('validates and registers all five Arduino lessons in the lesson registry', () => {
    for (const id of ARDUINO_LESSON_IDS) {
      const found = findLesson(id)
      expect(found.kind).toBe('reviewed')
      if (found.kind !== 'missing') {
        const checked = parseAndCheckLesson(found.lesson)
        expect(checked.ok ? [] : checked.issues).toEqual([])
      }
    }
  })

  it.each(ARDUINO_LESSON_IDS)('plays %s from start to completion', (lessonId) => {
    const found = findLesson(lessonId)
    expect(found.kind).toBe('reviewed')
    if (found.kind === 'missing') return

    let engine = createLessonEngine(found.lesson, arduinoAdapter)
    expect(currentStep(engine).id).toBe(found.lesson.steps[0].id)

    for (const action of ACTIONS[lessonId]) {
      engine = dispatchLessonAction(engine, arduinoAdapter, action)
    }

    expect(engine.status).toBe('completed')
    expect(engine.completedStepIds).toHaveLength(found.lesson.steps.length)
  })

  it('rejects an off-target control without advancing the lesson', () => {
    const found = findLesson('arduino-blink')
    expect(found.kind).toBe('reviewed')
    if (found.kind === 'missing') return

    let engine = createLessonEngine(found.lesson, arduinoAdapter)
    engine = dispatchLessonAction(engine, arduinoAdapter, {
      type: 'upload_sketch',
      target: targets.toolbarUpload,
    })

    expect(engine.stepIndex).toBe(0)
    expect(engine.incorrectAttempts).toBe(1)
  })
})
