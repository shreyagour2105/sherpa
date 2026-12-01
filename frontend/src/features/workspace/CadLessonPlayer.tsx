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
      adapter={cadAdapter}
      generated={generated}
      renderSimulator={({ state, onAction, onResetAll, highlightedTarget }) => (
        <CadSimulator
          state={state}
          onAction={onAction}
          onResetAll={onResetAll}
          highlightedTarget={highlightedTarget}
        />
      )}
      getCompletionSummary={completionSummary}
      resetDialogBody="Your part and progress in this lesson will be cleared and you’ll start again from step 1."
      getActionNudge={(step, action) => (action.type === 'camera' ? wrongGestureMessage(step, action.mode) : null)}
      getActionLabel={gestureLabel}
    />
  )
}
