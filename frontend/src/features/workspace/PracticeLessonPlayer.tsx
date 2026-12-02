import type { Lesson, PracticeAction } from '@sherpa/shared'
import { PRACTICE_CAPABILITIES } from '@sherpa/shared'
import { useMemo } from 'react'
import type { SimulatorAdapter } from '../../engine/simulatorAdapter'
import type { PracticeBase, PracticeSim } from '../../simulators/practice/types'
import { LessonPlayer } from './LessonPlayer'
import type { AnySimAction } from './simulatorAdapters'
import type { AnySimState } from './completionSummary'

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
    <LessonPlayer
      lesson={lesson}
      practice={{
        adapter: adapter as unknown as SimulatorAdapter<AnySimState, AnySimAction>,
        renderSimulator: ({ state, onAction, highlightedTarget }) => (
          <View state={state as unknown as S} onAction={onAction} highlightedTarget={highlightedTarget} />
        ),
        summarize: sim.summarize
          ? (l, state) => sim.summarize!(l, state as unknown as S)
          : (l) => `Lesson complete — ${l.title}.`,
        guideTarget: sim.guide ? (step, state) => sim.guide!(step, state as unknown as S) : undefined,
      }}
    />
  )
}
