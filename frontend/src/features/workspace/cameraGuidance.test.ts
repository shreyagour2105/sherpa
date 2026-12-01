import type { LessonStep } from '@sherpa/shared'
import { describe, expect, it } from 'vitest'
import { gestureLabel, wrongGestureMessage } from './cameraGuidance'

const panStep = { completion: { op: 'inRange', field: 'camera.panCount', min: 1, max: 1e6 } } as unknown as LessonStep
const clickStep = { completion: { op: 'actionPerformed', action: 'reset_view' } } as unknown as LessonStep

describe('camera guidance', () => {
  it('labels the gesture the step expects', () => {
    expect(gestureLabel(panStep)).toBe('right-drag or Shift + drag')
    expect(gestureLabel(clickStep)).toBeNull()
  })
  it('explains a wrong camera gesture and stays quiet otherwise', () => {
    expect(wrongGestureMessage(panStep, 'orbit')).toBe(
      'That rotated (orbited) the view. For this step, drag with the right mouse button (or hold Shift and drag).',
    )
    expect(wrongGestureMessage(panStep, 'pan')).toBeNull()
    expect(wrongGestureMessage(clickStep, 'orbit')).toBeNull()
  })
})
