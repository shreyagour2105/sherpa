import type { TutorContext } from '@sherpa/shared'
import { describe, expect, it } from 'vitest'
import { matchFaq, offlineAnswer, offlineLesson } from './offline'

const ctx = { simulator: 'onshape-sim', stepTitle: 'Draw a rectangle', stepHint: 'Use the Rectangle tool.' } as TutorContext

describe('offline fallback', () => {
  it('matches reviewed answers with the backend’s rule', () => {
    expect(matchFaq('Why do I need to dimension this sketch?', 'onshape-sim')?.id).toBe('cad-why-dimension')
    expect(offlineAnswer('Why does a part start as a flat sketch?', ctx).answer).toBe(
      'A sketch defines the two-dimensional shape and dimensions of your part. Extrusion then turns that profile into a three-dimensional solid.',
    )
    expect(offlineAnswer('How do I get back to the default view?', ctx).answer).toBe(
      'Click Reset view to restore the default camera orientation.',
    )
    expect(matchFaq('what is the weather', 'onshape-sim')).toBeUndefined()
  })
  it('uses the step hint only for “what do I do next?”, never as an answer to unrelated questions', () => {
    const unrelated = offlineAnswer('what is the weather', ctx)
    expect(unrelated.source).toBe('fallback')
    expect(unrelated.answer).not.toContain('Use the Rectangle tool.')
    expect(unrelated.answer).toMatch(/won['’]t guess/)
    expect(unrelated.notice).toMatchObject({ category: 'network', retryable: true, offlineAnswerAvailable: false })
    const stuck = offlineAnswer('I am stuck, what should I do?', ctx)
    expect(stuck.answer).toContain('Use the Rectangle tool.')
    expect(stuck.notice?.offlineAnswerAvailable).toBe(true)
  })
  it('serves the reviewed sample lesson only for the CAD simulator', () => {
    expect(offlineLesson('onshape-sim')?.lesson.id).toBe('cad-sketch-extrude')
    expect(offlineLesson('github-sim')).toBeNull()
  })
})

describe('practice-simulator starter questions', () => {
  it('every suggested starter has a reviewed offline answer', async () => {
    const { STARTER } = await import('../features/tutor/suggestedQuestions')
    for (const [sim, q] of Object.entries(STARTER)) {
      expect(matchFaq(q!, sim as never), `${sim}: ${q}`).toBeDefined()
    }
  })
})

describe('Digital Electronics starter questions', () => {
  it('each has a reviewed offline answer', () => {
    for (const q of ['How does a Half-Adder compute Sum and Carry?', 'How many rows does a truth table have?', 'What is the difference between OR and XOR?', 'When does an AND gate output 1?']) {
      expect(matchFaq(q, 'digital-electronics-sim'), q).toBeDefined()
    }
  })
})
