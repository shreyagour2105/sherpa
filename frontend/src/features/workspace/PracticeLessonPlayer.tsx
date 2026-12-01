import type { Lesson, PracticeAction } from '@sherpa/shared'
import { PRACTICE_CAPABILITIES } from '@sherpa/shared'
import { useMemo } from 'react'
import type { SimulatorAdapter } from '../../engine/simulatorAdapter'
import type { PracticeBase, PracticeSim } from '../../simulators/practice/types'
import { LessonPlayer } from './LessonPlayer'

/** Plays a lesson on one of the lightweight per-course practice simulators. */
export function PracticeLessonPlayer<S extends PracticeBase>({ lesson, sim }: { lesson: Lesson; sim: PracticeSim<S> }) {
  const adapter = useMemo<SimulatorAdapter<S, PracticeAction>>(
    () => ({
      id: sim.id,
      capabilities: PRACTICE_CAPABILITIES[sim.id],
      createInitialState: () => sim.init(lesson.id),
      applyAction: sim.reduce,
      getFields: sim.fields,
      getLastAction: (s) => s.lastAction,
    }),
    [sim, lesson.id],
  )
  const View = sim.View
  return (
    <LessonPlayer<S, PracticeAction>
      lesson={lesson}
      tool={sim.id}
      adapter={adapter}
      renderSimulator={({ state, onAction, highlightedTarget }) => (
        <View state={state} onAction={onAction} highlightedTarget={highlightedTarget} />
      )}
      summarize={sim.summarize ?? ((l) => `Lesson complete — ${l.title}.`)}
      guideTarget={sim.guide}
    />
  )
}
