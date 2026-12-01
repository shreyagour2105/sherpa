import {
  TutorContextSchema,
  evaluatePredicate,
  type Lesson,
  type LessonProgress,
  type LessonStep,
  type RecordedAction,
  type TutorContext,
} from '@sherpa/shared'
import { clearLessonProgress, saveLessonProgress } from './progressStorage'
import type { SimulatorAdapter } from './simulatorAdapter'

export interface LessonEngineState<TState> {
  lesson: Lesson
  simState: TState
  stepIndex: number
  /** Non-null when the learner is reviewing an earlier completed step (explanation-only; geometry preserved). */
  viewingStepIndex: number | null
  /** True when autoAdvance is off and the active step has just been completed, awaiting Continue. */
  pendingContinue: boolean
  autoAdvance: boolean
  completedStepIds: string[]
  status: 'in_progress' | 'completed'
  recordedActions: RecordedAction[]
  stepSnapshots: Record<number, TState>
  incorrectAttempts: number
  lastValidationFailure: string | null
  mistakeFeedback: string | null
  hintVisible: boolean
  ghostDemoVersion: number
  paused: boolean
}

export function createLessonEngine<TState, TAction extends { type: string; target: string }>(
  lesson: Lesson,
  adapter: SimulatorAdapter<TState, TAction>,
  options?: { autoAdvance?: boolean },
): LessonEngineState<TState> {
  const initialSim = adapter.createInitialState()
  return {
    lesson,
    simState: initialSim,
    stepIndex: 0,
    viewingStepIndex: null,
    pendingContinue: false,
    autoAdvance: options?.autoAdvance ?? true,
    completedStepIds: [],
    status: 'in_progress',
    recordedActions: [],
    stepSnapshots: { 0: initialSim },
    incorrectAttempts: 0,
    lastValidationFailure: null,
    mistakeFeedback: null,
    hintVisible: false,
    ghostDemoVersion: 1,
    paused: false,
  }
}

export function currentStep<TState>(engine: LessonEngineState<TState>): LessonStep {
  return engine.lesson.steps[Math.min(engine.stepIndex, engine.lesson.steps.length - 1)]
}

export function displayedStep<TState>(engine: LessonEngineState<TState>): LessonStep {
  const idx = engine.viewingStepIndex ?? engine.stepIndex
  return engine.lesson.steps[Math.min(idx, engine.lesson.steps.length - 1)]
}

function persistProgress<TState>(engine: LessonEngineState<TState>): void {
  const now = new Date().toISOString()
  const progress: LessonProgress = {
    lessonId: engine.lesson.id,
    stepIndex: engine.stepIndex,
    completedStepIds: engine.completedStepIds,
    status: engine.status,
    updatedAt: now,
    ...(engine.status === 'completed' ? { completedAt: now } : {}),
  }
  saveLessonProgress(progress)
}

function advanceOrComplete<TState>(
  engine: LessonEngineState<TState>,
  nextSimState: TState,
  completedStepIds: string[],
): LessonEngineState<TState> {
  const isLastStep = engine.stepIndex >= engine.lesson.steps.length - 1
  if (isLastStep) {
    const nextEngine: LessonEngineState<TState> = {
      ...engine,
      simState: nextSimState,
      completedStepIds,
      pendingContinue: false,
      viewingStepIndex: null,
      status: 'completed',
      lastValidationFailure: null,
      mistakeFeedback: null,
      hintVisible: false,
    }
    persistProgress(nextEngine)
    return nextEngine
  }

  const nextStepIndex = engine.stepIndex + 1
  const nextEngine: LessonEngineState<TState> = {
    ...engine,
    simState: nextSimState,
    stepIndex: nextStepIndex,
    viewingStepIndex: null,
    pendingContinue: false,
    completedStepIds,
    recordedActions: [],
    stepSnapshots: { ...engine.stepSnapshots, [nextStepIndex]: nextSimState },
    incorrectAttempts: 0,
    lastValidationFailure: null,
    mistakeFeedback: null,
    hintVisible: false,
    ghostDemoVersion: engine.ghostDemoVersion + 1,
  }
  persistProgress(nextEngine)
  return nextEngine
}

export function dispatchLessonAction<TState, TAction extends { type: string; target: string }>(
  engine: LessonEngineState<TState>,
  adapter: SimulatorAdapter<TState, TAction>,
  action: TAction,
): LessonEngineState<TState> {
  if (engine.paused) return engine

  // Once the lesson is completed (or awaiting Continue), still allow free exploration in the simulator.
  if (engine.status === 'completed' || engine.pendingContinue) {
    const nextSimState = adapter.applyAction(engine.simState, action)
    return { ...engine, simState: nextSimState }
  }

  // If the learner was reviewing an earlier step and interacts with the simulator, snap back to active step.
  const activeEngine = engine.viewingStepIndex !== null ? { ...engine, viewingStepIndex: null } : engine
  const step = currentStep(activeEngine)
  const isNeutral = adapter.capabilities.neutralTargets.includes(action.target)
  const isStepTarget = action.target === step.target || (step.allowedTargets?.includes(action.target) ?? false)

  if (!isNeutral && !isStepTarget) {
    const incorrectAttempts = activeEngine.incorrectAttempts + 1
    return {
      ...activeEngine,
      incorrectAttempts,
      lastValidationFailure: `That control isn't needed for "${step.title}".`,
      mistakeFeedback: step.commonMistake,
      hintVisible: activeEngine.hintVisible || incorrectAttempts >= 2,
    }
  }

  const nextSimState = adapter.applyAction(activeEngine.simState, action)
  const lastAction = adapter.getLastAction(nextSimState)
  const fields = adapter.getFields(nextSimState)

  if (lastAction && !lastAction.ok) {
    const incorrectAttempts = activeEngine.incorrectAttempts + 1
    const matchedMistake = step.mistakes?.find((rule) => evaluatePredicate(rule.when, fields, activeEngine.recordedActions))
    return {
      ...activeEngine,
      simState: nextSimState,
      incorrectAttempts,
      lastValidationFailure: lastAction.message ?? 'Action not valid right now.',
      mistakeFeedback: matchedMistake?.feedback ?? activeEngine.mistakeFeedback,
      hintVisible: activeEngine.hintVisible || incorrectAttempts >= 2,
    }
  }

  const nextActions =
    isNeutral && !isStepTarget
      ? activeEngine.recordedActions
      : [...activeEngine.recordedActions, { type: action.type, target: action.target }]

  const matchedMistake = step.mistakes?.find((rule) => evaluatePredicate(rule.when, fields, nextActions))
  if (matchedMistake) {
    const incorrectAttempts = activeEngine.incorrectAttempts + 1
    return {
      ...activeEngine,
      simState: nextSimState,
      recordedActions: nextActions,
      incorrectAttempts,
      lastValidationFailure: matchedMistake.feedback,
      mistakeFeedback: matchedMistake.feedback,
      hintVisible: activeEngine.hintVisible || incorrectAttempts >= 2,
    }
  }

  const completed = evaluatePredicate(step.completion, fields, nextActions)
  if (!completed) {
    return {
      ...activeEngine,
      simState: nextSimState,
      recordedActions: nextActions,
      lastValidationFailure: null,
      mistakeFeedback: null,
    }
  }

  const completedStepIds = activeEngine.completedStepIds.includes(step.id)
    ? activeEngine.completedStepIds
    : [...activeEngine.completedStepIds, step.id]

  if (!activeEngine.autoAdvance && activeEngine.stepIndex < activeEngine.lesson.steps.length - 1) {
    const pendingEngine: LessonEngineState<TState> = {
      ...activeEngine,
      simState: nextSimState,
      completedStepIds,
      pendingContinue: true,
      recordedActions: nextActions,
      lastValidationFailure: null,
      mistakeFeedback: null,
      hintVisible: false,
    }
    persistProgress(pendingEngine)
    return pendingEngine
  }

  return advanceOrComplete({ ...activeEngine, recordedActions: nextActions }, nextSimState, completedStepIds)
}

export function continueToNextStep<TState>(engine: LessonEngineState<TState>): LessonEngineState<TState> {
  if (!engine.pendingContinue) return engine
  return advanceOrComplete(engine, engine.simState, engine.completedStepIds)
}

/**
 * Allows revisiting completed steps (or returning to the active step) in
 * explanation-only mode without mutating or losing the learner's 3D geometry.
 * Unfinished future steps cannot be skipped to.
 */
export function revisitStep<TState>(
  engine: LessonEngineState<TState>,
  targetIndex: number,
): LessonEngineState<TState> {
  if (targetIndex < 0 || targetIndex >= engine.lesson.steps.length) return engine
  if (targetIndex > engine.stepIndex && engine.status !== 'completed') return engine
  if (targetIndex === engine.stepIndex && engine.status !== 'completed') {
    return { ...engine, viewingStepIndex: null }
  }
  return { ...engine, viewingStepIndex: targetIndex }
}

export function setAutoAdvance<TState>(
  engine: LessonEngineState<TState>,
  autoAdvance: boolean,
): LessonEngineState<TState> {
  if (autoAdvance && engine.pendingContinue) {
    return advanceOrComplete({ ...engine, autoAdvance }, engine.simState, engine.completedStepIds)
  }
  return { ...engine, autoAdvance }
}

export function restartCurrentStep<TState>(engine: LessonEngineState<TState>): LessonEngineState<TState> {
  const snapshot = engine.stepSnapshots[engine.stepIndex] ?? engine.stepSnapshots[0]
  return {
    ...engine,
    simState: snapshot,
    viewingStepIndex: null,
    pendingContinue: false,
    status: 'in_progress',
    recordedActions: [],
    incorrectAttempts: 0,
    lastValidationFailure: null,
    mistakeFeedback: null,
    hintVisible: false,
    ghostDemoVersion: engine.ghostDemoVersion + 1,
  }
}

export function resetLessonEngine<TState, TAction extends { type: string; target: string }>(
  engine: LessonEngineState<TState>,
  adapter: SimulatorAdapter<TState, TAction>,
): LessonEngineState<TState> {
  clearLessonProgress(engine.lesson.id)
  return createLessonEngine(engine.lesson, adapter, { autoAdvance: engine.autoAdvance })
}

export function triggerGhostReplay<TState>(engine: LessonEngineState<TState>): LessonEngineState<TState> {
  return { ...engine, ghostDemoVersion: engine.ghostDemoVersion + 1 }
}

export function showStepHint<TState>(engine: LessonEngineState<TState>): LessonEngineState<TState> {
  return { ...engine, hintVisible: true }
}

export function toggleLessonPause<TState>(engine: LessonEngineState<TState>): LessonEngineState<TState> {
  return { ...engine, paused: !engine.paused }
}

export function buildTutorContext<TState, TAction extends { type: string; target: string }>(
  engine: LessonEngineState<TState>,
  adapter: SimulatorAdapter<TState, TAction>,
): TutorContext {
  const step = currentStep(engine)
  const fields = adapter.getFields(engine.simState)
  const boundedFields: Record<string, string | number | boolean | null> = {}
  for (const key of Object.keys(fields).slice(0, 40)) {
    boundedFields[key] = fields[key]
  }
  return TutorContextSchema.parse({
    lessonId: engine.lesson.id,
    lessonTitle: engine.lesson.title,
    simulator: adapter.id,
    stepId: step.id,
    stepIndex: engine.stepIndex,
    stepCount: engine.lesson.steps.length,
    stepTitle: step.title,
    stepNarration: step.narration,
    stepHint: step.hint,
    commonMistake: step.commonMistake,
    lessonStatus: engine.status,
    simulatorState: boundedFields,
    lastAction: adapter.getLastAction(engine.simState),
    lastValidationFailure: engine.lastValidationFailure,
    incorrectAttempts: engine.incorrectAttempts,
  })
}
