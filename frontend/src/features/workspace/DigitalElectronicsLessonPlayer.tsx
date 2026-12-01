import type { DeAction, Lesson } from '@sherpa/shared'
import { deAdapter, type DeState } from '../../simulators/digital-electronics/deAdapter'
import { DigitalElectronicsSimulator } from '../../simulators/digital-electronics/DigitalElectronicsSimulator'
import { LessonPlayer } from './LessonPlayer'

/** Niharika's Digital Electronics simulator, played through the shared lesson workspace. */
export function DigitalElectronicsLessonPlayer({ lesson, generated }: { lesson: Lesson; generated?: { source: 'live' | 'fallback'; model?: string } }) {
  return (
    <LessonPlayer<DeState, DeAction>
      lesson={lesson}
      generated={generated}
      tool="digital-electronics-sim"
      adapter={deAdapter}
      renderSimulator={({ state, onAction, onResetAll, highlightedTarget }) => (
        <DigitalElectronicsSimulator state={state} onAction={onAction} onResetAll={onResetAll} highlightedTarget={highlightedTarget} />
      )}
      summarize={(l, state) =>
        state.mode === 'half-adder'
          ? `Lesson complete — Half-Adder verified (${state.testedCombinations.length}/4 combinations tested).`
          : `Lesson complete — ${l.title} (${state.gateType} gate).`
      }
      completionNote="Keep experimenting with the switches, or take the 15-question quiz on the Digital Electronics course page."
    />
  )
}
