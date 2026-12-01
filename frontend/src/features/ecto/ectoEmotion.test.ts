import { describe, expect, it } from 'vitest'
import { ectoEmotion } from './ectoEmotion'

describe('ectoEmotion', () => {
  const base = { status: 'in_progress' as const, hasMistake: false, hintVisible: false }
  it('celebrates completion above everything else', () => {
    expect(ectoEmotion({ ...base, status: 'completed', hasMistake: true })).toBe('celebrating')
  })
  it('reacts to mistakes, then hints, then the authored emotion', () => {
    expect(ectoEmotion({ ...base, hasMistake: true, hintVisible: true })).toBe('concerned')
    expect(ectoEmotion({ ...base, hintVisible: true })).toBe('curious')
    expect(ectoEmotion({ ...base, stepEmotion: 'neutral' })).toBe('neutral')
    expect(ectoEmotion(base)).toBe('encouraging')
  })
})
