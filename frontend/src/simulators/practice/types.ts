import type { FieldMap, GhostAction, Lesson, LessonStep, PracticeAction, PracticeSimulatorId } from '@sherpa/shared'
import type { ComponentType } from 'react'
import type { ActionResult } from '../../engine/simulatorAdapter'

/** Fields every practice simulator state carries. */
export interface PracticeBase {
  revision: number
  lastAction: ActionResult | null
}

export interface PracticeViewProps<S> {
  state: S
  onAction: (action: PracticeAction) => void
  highlightedTarget: string | null
}

/**
 * Everything the generic player needs to run one course's simulator.
 * `init` receives the lesson id so each lesson can start from its own
 * scenario (lesson 2 never makes the learner redo lesson 1).
 */
export interface PracticeSim<S extends PracticeBase> {
  id: PracticeSimulatorId
  init: (lessonId: string) => S
  reduce: (state: S, action: PracticeAction) => S
  fields: (state: S) => FieldMap
  View: ComponentType<PracticeViewProps<S>>
  summarize?: (lesson: Lesson, state: S) => string
  /** When the step's control is on another tab, point at that tab instead. */
  guide?: (step: LessonStep, state: S) => { target: string; action: GhostAction } | null
}

/** Applies a patch, bumps the revision and records the outcome of the action. */
export function done<S extends PracticeBase>(
  state: S,
  action: PracticeAction,
  patch: Partial<S>,
  ok = true,
  message?: string,
): S {
  const result: ActionResult = { type: action.type, target: action.target, ok }
  if (message) result.message = message.length > 280 ? `${message.slice(0, 277)}…` : message
  return { ...state, ...patch, revision: state.revision + 1, lastAction: result }
}

/** Point the ghost at a tab when the control lives on another tab. */
export function pointAtTab(target: string): { target: string; action: GhostAction } {
  return { target, action: { type: 'click', target } }
}
