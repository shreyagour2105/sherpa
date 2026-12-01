import type { CadAction, CadState, Lesson } from '@sherpa/shared'
import { cadAdapter } from '../../simulators/cad/cadAdapter'
import { CadSimulator } from '../../simulators/cad/CadSimulator'
import { gestureLabel, wrongGestureMessage } from './cameraGuidance'
import { completionSummary } from './completionSummary'
import { LessonPlayer } from './LessonPlayer'

export interface CadLessonPlayerProps {
  lesson: Lesson
  generated?: { source: 'live' | 'fallback'; model?: string }
}

export function CadLessonPlayer({ lesson, generated }: CadLessonPlayerProps) {
  return (
    <LessonPlayer<CadState, CadAction>
      lesson={lesson}
      generated={generated}
      tool="onshape-sim"
      adapter={cadAdapter}
      renderSimulator={(p) => <CadSimulator {...p} />}
      summarize={completionSummary}
      // Camera gestures are always allowed, so the engine stays silent when the
      // learner orbits on a pan step. Say which gesture this step wants instead.
      inspectAction={(step, action) => (action.type === 'camera' ? wrongGestureMessage(step, action.mode) : undefined)}
      ghostLabel={gestureLabel}
    />
  )
}
