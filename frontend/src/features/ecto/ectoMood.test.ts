import { describe, expect, it } from 'vitest'
import { ectoMood, type EctoMoodInput } from './ectoMood'

const base: EctoMoodInput = { lessonStatus: 'in_progress', tutor: 'idle', speaking: false, demonstrating: false, hasMistake: false }

describe('ectoMood', () => {
  it('follows the voice tutor first', () => {
    expect(ectoMood({ ...base, tutor: 'recording', speaking: true })).toBe('listening')
    expect(ectoMood({ ...base, tutor: 'thinking' })).toBe('thinking')
    expect(ectoMood({ ...base, tutor: 'transcribing' })).toBe('thinking')
    expect(ectoMood({ ...base, speaking: true, hasMistake: true })).toBe('talking')
  })
  it('then reacts to the lesson', () => {
    expect(ectoMood({ ...base, lessonStatus: 'completed' })).toBe('success')
    expect(ectoMood({ ...base, hasMistake: true, demonstrating: true })).toBe('confused')
    expect(ectoMood({ ...base, demonstrating: true })).toBe('pointing')
    expect(ectoMood({ ...base, stepEmotion: 'curious' })).toBe('thinking')
    expect(ectoMood(base)).toBe('idle')
  })
})
