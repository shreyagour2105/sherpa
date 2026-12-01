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
): LessonEngineState<TState> {
  const initialSim = adapter.createInitialState()
  return {
    lesson,
    simState: initialSim,
    stepIndex: 0,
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

export function dispatchLessonAction<TState, TAction extends { type: string; target: string }>(
  engine: LessonEngineState<TState>,
  adapter: SimulatorAdapter<TState, TAction>,
  action: TAction,
): LessonEngineState<TState> {
  if (engine.paused) return engine

  // Once the lesson is completed, still allow free exploration in the simulator.
  if (engine.status === 'completed') {
    const nextSimState = adapter.applyAction(engine.simState, action)
    return { ...engine, simState: nextSimState }
  }

  const step = currentStep(engine)
  const isNeutral = adapter.capabilities.neutralTargets.includes(action.target)
  const isStepTarget = action.target === step.target || (step.allowedTargets?.includes(action.target) ?? false)

  if (!isNeutral && !isStepTarget) {
    const incorrectAttempts = engine.incorrectAttempts + 1
    return {
      ...engine,
      incorrectAttempts,
      lastValidationFailure: `That control isn't needed for "${step.title}".`,
      mistakeFeedback: step.commonMistake,
      hintVisible: engine.hintVisible || incorrectAttempts >= 2,
    }
  }

  const nextSimState = adapter.applyAction(engine.simState, action)
  const lastAction = adapter.getLastAction(nextSimState)
  const fields = adapter.getFields(nextSimState)

  if (lastAction && !lastAction.ok) {
    const incorrectAttempts = engine.incorrectAttempts + 1
    const matchedMistake = step.mistakes?.find((rule) => evaluatePredicate(rule.when, fields, engine.recordedActions))
    return {
      ...engine,
      simState: nextSimState,
      incorrectAttempts,
      lastValidationFailure: lastAction.message ?? 'Action not valid right now.',
      mistakeFeedback: matchedMistake?.feedback ?? engine.mistakeFeedback,
      hintVisible: engine.hintVisible || incorrectAttempts >= 2,
    }
  }

  // Neutral controls (camera, Reset view) never count as mistakes, but when the
  // step itself asks for one, the action must still be recorded so that an
  // actionPerformed completion check can pass.
  const nextActions =
    isNeutral && !isStepTarget
      ? engine.recordedActions
      : [...engine.recordedActions, { type: action.type, target: action.target }]

  const matchedMistake = step.mistakes?.find((rule) => evaluatePredicate(rule.when, fields, nextActions))
  if (matchedMistake) {
    const incorrectAttempts = engine.incorrectAttempts + 1
    return {
      ...engine,
      simState: nextSimState,
      recordedActions: nextActions,
      incorrectAttempts,
      lastValidationFailure: matchedMistake.feedback,
      mistakeFeedback: matchedMistake.feedback,
      hintVisible: engine.hintVisible || incorrectAttempts >= 2,
    }
  }

  const completed = evaluatePredicate(step.completion, fields, nextActions)
  if (!completed) {
    return {
      ...engine,
      simState: nextSimState,
      recordedActions: nextActions,
      lastValidationFailure: null,
      mistakeFeedback: null,
    }
  }

  const completedStepIds = engine.completedStepIds.includes(step.id)
    ? engine.completedStepIds
    : [...engine.completedStepIds, step.id]

  const isLastStep = engine.stepIndex >= engine.lesson.steps.length - 1
  if (isLastStep) {
    const nextEngine: LessonEngineState<TState> = {
      ...engine,
      simState: nextSimState,
      completedStepIds,
      status: 'completed',
      recordedActions: nextActions,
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

export function restartCurrentStep<TState>(engine: LessonEngineState<TState>): LessonEngineState<TState> {
  const snapshot = engine.stepSnapshots[engine.stepIndex] ?? engine.stepSnapshots[0]
  return {
    ...engine,
    simState: snapshot,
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
  return createLessonEngine(engine.lesson, adapter)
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
