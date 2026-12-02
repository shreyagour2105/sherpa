import { evaluatePredicate, type LessonProgress, type Predicate, type RecordedAction } from '@sherpa/shared'
import { saveLessonProgress } from './progressStorage'
import type { SimulatorAdapter } from './simulatorAdapter'

/**
 * Independent-assessment engine for challenge labs and final projects.
 *
 * There is no step sequence here: no allowed-target filtering, no step narration, no hints, no
 * ghost demonstrations and no automatic progression. Every simulator control works. The learner
 * asks for a check, and each requirement is evaluated against the real simulator state.
 */
export interface Requirement {
  id: string
  text: string
  check: Predicate
  /** For requirements the simulator can only show momentarily (e.g. the last Octave result): once met they stay met. */
  sticky?: boolean
}

export interface RequirementResult {
  id: string
  passed: boolean
}

export interface AssessmentState<TState> {
  assessmentId: string
  simState: TState
  actions: RecordedAction[]
  latched: string[]
  checks: number
  /** Latest Check My Work outcome; null until the learner asks for one. */
  results: RequirementResult[] | null
  status: 'in_progress' | 'completed'
}

export function createAssessment<TState, TAction extends { type: string; target: string }>(
  assessmentId: string,
  adapter: SimulatorAdapter<TState, TAction>,
): AssessmentState<TState> {
  return { assessmentId, simState: adapter.createInitialState(), actions: [], latched: [], checks: 0, results: null, status: 'in_progress' }
}

function latch<TState, TAction extends { type: string; target: string }>(
  state: AssessmentState<TState>,
  adapter: SimulatorAdapter<TState, TAction>,
  requirements: readonly Requirement[],
  simState: TState,
  actions: RecordedAction[],
): string[] {
  const fields = adapter.getFields(simState)
  const next = new Set(state.latched)
  for (const r of requirements) if (r.sticky && evaluatePredicate(r.check, fields, actions)) next.add(r.id)
  return next.size === state.latched.length ? state.latched : [...next]
}

export function dispatchAssessmentAction<TState, TAction extends { type: string; target: string }>(
  state: AssessmentState<TState>,
  adapter: SimulatorAdapter<TState, TAction>,
  requirements: readonly Requirement[],
  action: TAction,
): AssessmentState<TState> {
  const simState = adapter.applyAction(state.simState, action)
  const last = adapter.getLastAction(simState)
  const actions = last && !last.ok ? state.actions : [...state.actions, { type: action.type, target: action.target }]
  // Earlier results describe the previous state, so they are cleared rather than shown stale.
  return { ...state, simState, actions, latched: latch(state, adapter, requirements, simState, actions), results: null }
}

export function checkMyWork<TState, TAction extends { type: string; target: string }>(
  state: AssessmentState<TState>,
  adapter: SimulatorAdapter<TState, TAction>,
  requirements: readonly Requirement[],
  persistAs: string,
): AssessmentState<TState> {
  const fields = adapter.getFields(state.simState)
  const results = requirements.map((r) => ({
    id: r.id,
    passed: evaluatePredicate(r.check, fields, state.actions) || (r.sticky === true && state.latched.includes(r.id)),
  }))
  const allPassed = results.every((r) => r.passed)
  if (allPassed && state.status !== 'completed') {
    const now = new Date().toISOString()
    const progress: LessonProgress = { lessonId: persistAs, stepIndex: 0, completedStepIds: [], status: 'completed', updatedAt: now, completedAt: now }
    saveLessonProgress(progress)
  }
  return { ...state, checks: state.checks + 1, results, status: allPassed ? 'completed' : state.status }
}

export function resetAssessment<TState, TAction extends { type: string; target: string }>(
  state: AssessmentState<TState>,
  adapter: SimulatorAdapter<TState, TAction>,
): AssessmentState<TState> {
  return { ...createAssessment(state.assessmentId, adapter), checks: state.checks }
}
