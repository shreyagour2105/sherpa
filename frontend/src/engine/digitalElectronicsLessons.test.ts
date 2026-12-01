import { parseAndCheckLesson } from '@sherpa/shared'
import { describe, expect, it } from 'vitest'
import { createLessonEngine, currentStep, dispatchLessonAction } from './lessonEngine'
import { findLesson } from '../features/lessons/lessonRegistry'
import { DE_TARGET_IDS, deAdapter } from '../simulators/digital-electronics/deAdapter'

const DE_LESSON_IDS = [
  'de-and-gate',
  'de-or-not-gates',
  'de-nand-nor-xor',
  'de-truth-tables',
  'de-half-adder',
] as const

describe('Digital Electronics lessons & adapter integration', () => {
  it('validates and registers all five Digital Electronics lessons in the lesson registry', () => {
    for (const id of DE_LESSON_IDS) {
      const found = findLesson(id)
      expect(found.kind).toBe('reviewed')
      if (found.kind !== 'missing') {
        const checked = parseAndCheckLesson(found.lesson)
        expect(checked.ok ? [] : checked.issues).toEqual([])
      }
    }
  })

  it('plays through Lesson 1 (AND Gate) from start to completion', () => {
    const found = findLesson('de-and-gate')
    expect(found.kind).toBe('reviewed')
    if (found.kind === 'missing') return

    let engine = createLessonEngine(found.lesson, deAdapter)
    expect(currentStep(engine).id).toBe('select-and-gate')

    engine = dispatchLessonAction(engine, deAdapter, {
      type: 'select_gate',
      target: DE_TARGET_IDS.gateAnd,
      gate: 'AND',
    })
    expect(currentStep(engine).id).toBe('test-single-high')

    engine = dispatchLessonAction(engine, deAdapter, {
      type: 'toggle_input',
      target: DE_TARGET_IDS.switchA,
      input: 'a',
    })
    expect(currentStep(engine).id).toBe('test-both-high')

    engine = dispatchLessonAction(engine, deAdapter, {
      type: 'toggle_input',
      target: DE_TARGET_IDS.switchB,
      input: 'b',
    })
    expect(engine.status).toBe('completed')
  })

  it('plays through Lesson 5 (Half-Adder) and verifies Sum, Carry, and truth table', () => {
    const found = findLesson('de-half-adder')
    expect(found.kind).toBe('reviewed')
    if (found.kind === 'missing') return

    let engine = createLessonEngine(found.lesson, deAdapter)
    engine = dispatchLessonAction(engine, deAdapter, {
      type: 'select_mode',
      target: DE_TARGET_IDS.modeHalfAdder,
      mode: 'half-adder',
    })
    expect(currentStep(engine).id).toBe('test-half-adder-sum')

    engine = dispatchLessonAction(engine, deAdapter, {
      type: 'toggle_input',
      target: DE_TARGET_IDS.switchA,
      input: 'a',
    })
    expect(currentStep(engine).id).toBe('test-half-adder-carry')

    engine = dispatchLessonAction(engine, deAdapter, {
      type: 'toggle_input',
      target: DE_TARGET_IDS.switchB,
      input: 'b',
    })
    expect(currentStep(engine).id).toBe('verify-half-adder-table')

    engine = dispatchLessonAction(engine, deAdapter, {
      type: 'generate_truth_table',
      target: DE_TARGET_IDS.truthTableGenerate,
    })
    expect(engine.status).toBe('completed')
  })
})
