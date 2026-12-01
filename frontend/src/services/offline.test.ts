import type { TutorContext } from '@sherpa/shared'
import { describe, expect, it } from 'vitest'
import { matchFaq, offlineAnswer, offlineLesson } from './offline'

const ctx = { simulator: 'onshape-sim', stepHint: 'Use the Rectangle tool.' } as TutorContext

describe('offline fallback', () => {
  it('matches reviewed answers with the backend’s rule', () => {
    expect(matchFaq('Why do I need to dimension this sketch?', 'onshape-sim')?.id).toBe('cad-why-dimension')
    expect(matchFaq('Why does a part start as a flat sketch?', 'onshape-sim')?.id).toBe('cad-sketch-vs-solid')
    expect(matchFaq('what is the weather', 'onshape-sim')).toBeUndefined()
  })
  it('falls back to the step hint and always labels the source', () => {
    const a = offlineAnswer('what is the weather', ctx)
    expect(a.source).toBe('fallback')
    expect(a.answer).toContain('Use the Rectangle tool.')
  })
  it('serves the reviewed sample lesson only for the CAD simulator', () => {
    expect(offlineLesson('onshape-sim')?.lesson.id).toBe('cad-sketch-extrude')
    expect(offlineLesson('github-sim')).toBeNull()
  })
})
