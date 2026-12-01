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
  it('communicates offline limitation honestly and always labels the source', () => {
    const a = offlineAnswer('what is the weather', ctx)
    expect(a.source).toBe('fallback')
    expect(a.answer).toContain("Offline guidance doesn't cover that specific question")
  })
  it('serves the reviewed sample lesson only for the CAD simulator', () => {
    expect(offlineLesson('onshape-sim')?.lesson.id).toBe('cad-sketch-extrude')
    expect(offlineLesson('github-sim')).toBeNull()
  })
})
