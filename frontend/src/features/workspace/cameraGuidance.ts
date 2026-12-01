import type { LessonStep } from '@sherpa/shared'

type Gesture = 'orbit' | 'pan' | 'zoom'

const HOW: Record<Gesture, string> = {
  orbit: 'drag with the left mouse button',
  pan: 'drag with the right mouse button (or hold Shift and drag)',
  zoom: 'scroll the mouse wheel (or pinch on a trackpad)',
}

const DID: Record<Gesture, string> = {
  orbit: 'rotated (orbited) the view',
  pan: 'panned the view',
  zoom: 'zoomed the view',
}

/** The camera gesture a step's completion check is waiting for, if any. */
export function expectedGesture(step: LessonStep): Gesture | null {
  const c = step.completion
  if (c.op !== 'inRange') return null
  const m = /^camera\.(orbit|pan|zoom)Count$/.exec(c.field)
  return m ? (m[1] as Gesture) : null
}

/** Label for the ghost cursor, so a demonstrated drag says which button. */
export function gestureLabel(step: LessonStep): string | null {
  switch (expectedGesture(step)) {
    case 'pan':
      return 'right-drag or Shift + drag'
    case 'zoom':
      return 'scroll the wheel here'
    case 'orbit':
      return 'left-drag like this'
    default:
      return null
  }
}

/** Explains a camera gesture that worked but wasn't the one this step needs. */
export function wrongGestureMessage(step: LessonStep, did: Gesture): string | null {
  const want = expectedGesture(step)
  if (!want || want === did) return null
  return `That ${DID[did]}. For this step, ${HOW[want]}.`
}
