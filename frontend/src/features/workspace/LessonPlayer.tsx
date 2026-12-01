import type { GhostAction, Lesson, LessonStep, SimulatorId, TutorContext } from '@sherpa/shared'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  buildTutorContext,
  createLessonEngine,
  currentStep,
  dispatchLessonAction,
  resetLessonEngine,
  restartCurrentStep,
  showStepHint,
  triggerGhostReplay,
  type LessonEngineState,
} from '../../engine/lessonEngine'
import { loadLessonProgress } from '../../engine/progressStorage'
import type { SimulatorAdapter } from '../../engine/simulatorAdapter'
import { getHint } from '../../services/api'
import { courseForLesson } from '../catalogue/courses'
import { GhostOverlay } from '../ecto/GhostOverlay'
import { findLesson } from '../lessons/lessonRegistry'
import { TutorPanel } from '../tutor/TutorPanel'
import type { TutorPhase } from '../tutor/useTutor'
import { CaptionBar } from './CaptionBar'
import { CompletionPanel } from './CompletionPanel'
import { ConfirmDialog } from './ConfirmDialog'
import { LessonRail } from './LessonRail'
import { ToolSwitcher } from './ToolSwitcher'

const INACTIVITY_HINT_MS = 15_000
const VOICE_KEY = 'sherpa.voice'

function readVoicePref(): boolean {
  try {
    return window.localStorage.getItem(VOICE_KEY) !== 'off'
  } catch {
    return true
  }
}

interface HintState {
  key: string
  text: string
  source: 'live' | 'fallback' | 'lesson'
}

type BaseAction = { type: string; target: string }

export interface SimulatorRenderProps<TState, TAction> {
  state: TState
  onAction: (action: TAction) => void
  onResetAll: () => void
  highlightedTarget: string | null
}

export interface LessonPlayerProps<TState extends { revision: number }, TAction extends BaseAction> {
  lesson: Lesson
  generated?: { source: 'live' | 'fallback'; model?: string }
  tool: SimulatorId
  adapter: SimulatorAdapter<TState, TAction>
  renderSimulator: (props: SimulatorRenderProps<TState, TAction>) => ReactNode
  /** One sentence describing what the learner actually made, read from the simulator state. */
  summarize: (lesson: Lesson, state: TState) => string
  /** Optional extra guidance for an action the engine treats as neutral. undefined = no change. */
  inspectAction?: (step: LessonStep, action: TAction) => string | null | undefined
  /** Optional override for the ghost cursor's small label. */
  ghostLabel?: (step: LessonStep) => string | null
  /**
   * Optional: when the step's control isn't on screen yet (another tab or page),
   * return the control that leads there so Ecto can point at it instead.
   */
  guideTarget?: (step: LessonStep, state: TState) => { target: string; action: GhostAction } | null
  /** Optional line under the completion summary (e.g. where the course quiz is). */
  completionNote?: string
}

/** Simulator-agnostic lesson workspace: rail, captions, Ecto, ghost overlay, tutor, reset, completion. */
export function LessonPlayer<TState extends { revision: number }, TAction extends BaseAction>({
  lesson,
  generated,
  tool,
  adapter,
  renderSimulator,
  summarize,
  inspectAction,
  ghostLabel,
  guideTarget,
  completionNote,
}: LessonPlayerProps<TState, TAction>) {
  const [engine, setEngine] = useState<LessonEngineState<TState>>(() => createLessonEngine(lesson, adapter))
  const [voiceOn, setVoiceOn] = useState(readVoicePref)
  const [tutorPhase, setTutorPhase] = useState<TutorPhase>('idle')
  const [confirmReset, setConfirmReset] = useState(false)
  const [hint, setHint] = useState<HintState | null>(null)
  const [hintLoading, setHintLoading] = useState(false)
  const [nudge, setNudge] = useState<{ key: string; text: string } | null>(null)
  const [completedBefore] = useState(() => loadLessonProgress(lesson.id)?.status === 'completed')
  const engineRef = useRef(engine)

  useEffect(() => {
    engineRef.current = engine
  }, [engine])

  const step = currentStep(engine)
  const stepKey = `${lesson.id}:${engine.stepIndex}`
  const playKey = `${stepKey}:${engine.ghostDemoVersion}`
  const course = courseForLesson(lesson.id)
  const inProgress = engine.status === 'in_progress'
  const visibleHint = hint && hint.key === stepKey ? hint : null
  const visibleNudge = nudge && nudge.key === stepKey ? nudge.text : null
  const guide = inProgress ? (guideTarget?.(step, engine.simState) ?? null) : null
  const pointTarget = guide?.target ?? step.target
  const pointAction = guide?.action ?? step.ghostAction
  const feedback = inProgress ? (engine.mistakeFeedback ?? engine.lastValidationFailure ?? visibleNudge) : null

  const getContext = useCallback((): TutorContext => buildTutorContext(engineRef.current, adapter), [adapter])

  const requestHint = useCallback(
    async (reason: 'requested' | 'inactivity') => {
      const key = `${engineRef.current.lesson.id}:${engineRef.current.stepIndex}`
      const fallback = currentStep(engineRef.current).hint
      setHintLoading(reason === 'requested')
      setEngine((prev) => showStepHint(prev))
      try {
        const res = await getHint(getContext(), reason)
        setHint({ key, text: res.hint, source: res.source })
      } catch {
        setHint({ key, text: fallback, source: 'lesson' })
      } finally {
        setHintLoading(false)
      }
    },
    [getContext],
  )

  // Inactivity hint: 15 s on a step without any simulator change. Never auto-advances.
  useEffect(() => {
    if (!inProgress || visibleHint || tutorPhase !== 'idle') return
    const timer = window.setTimeout(() => void requestHint('inactivity'), INACTIVITY_HINT_MS)
    return () => window.clearTimeout(timer)
  }, [inProgress, visibleHint, tutorPhase, engine.stepIndex, engine.simState.revision, requestHint])

  const toggleVoice = () => {
    setVoiceOn((on) => {
      try {
        window.localStorage.setItem(VOICE_KEY, on ? 'off' : 'on')
      } catch {
        // preference is best-effort
      }
      return !on
    })
  }

  const handleAction = (action: TAction) => {
    const text = inProgress ? inspectAction?.(step, action) : undefined
    if (text !== undefined) setNudge(text ? { key: stepKey, text } : null)
    setEngine((prev) => dispatchLessonAction(prev, adapter, action))
  }
  const doReset = () => {
    setEngine((prev) => resetLessonEngine(prev, adapter))
    setHint(null)
    setConfirmReset(false)
  }

  const lessonIds = course?.lessonIds ?? []
  const nextId = lessonIds[lessonIds.indexOf(lesson.id) + 1]
  const nextLookup = nextId ? findLesson(nextId) : null
  const nextLesson = nextLookup && nextLookup.kind !== 'missing' ? { id: nextId, title: nextLookup.lesson.title } : null

  const announcement = inProgress
    ? `Step ${engine.stepIndex + 1} of ${lesson.steps.length}: ${step.title}`
    : `All ${lesson.steps.length} steps done. Well done — ${lesson.title} is finished.`

  return (
    <div className="flex h-[calc(100dvh-var(--preview-banner,0px))] min-h-[560px] flex-col bg-[#F4F2EC] text-[#252923]">
      <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-[#252923]/10 bg-white px-4">
        <div className="flex min-w-0 items-center gap-2 text-sm">
          <Link to="/" className="font-serif text-lg leading-none tracking-tight hover:text-[#56764B]">
            Sherpa
          </Link>
          <span aria-hidden="true" className="text-[#252923]/30">
            /
          </span>
          {course ? (
            <Link to={`/courses/${course.id}`} className="truncate text-[#252923]/70 hover:text-[#56764B]">
              {course.title}
            </Link>
          ) : (
            <Link to="/generate" className="truncate text-[#252923]/70 hover:text-[#56764B]">
              Generated lessons
            </Link>
          )}
          <span aria-hidden="true" className="text-[#252923]/30">
            /
          </span>
          <h1 className="truncate font-medium">{lesson.title}</h1>
          {generated && (
            <span
              className={[
                'shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium',
                generated.source === 'live' ? 'bg-[#CEDCC5] text-[#252923]' : 'bg-[#f3e6c8] text-[#5c4413]',
              ].join(' ')}
            >
              {generated.source === 'live' ? 'Generated live by AI' : 'Offline fallback lesson'}
            </span>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <ToolSwitcher current={tool} />
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="cursor-pointer rounded-md border border-[#252923]/15 px-2.5 py-1 text-xs font-medium hover:bg-[#F4F2EC]"
          >
            Reset lesson
          </button>
          <Link
            to={course ? `/courses/${course.id}` : '/courses'}
            className="rounded-md px-2.5 py-1 text-xs font-medium text-[#252923]/80 hover:bg-[#F4F2EC]"
          >
            Exit
          </Link>
        </div>
      </header>

      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </p>

      <div className="flex min-h-0 flex-1">
        <LessonRail
          course={course}
          lesson={lesson}
          stepIndex={engine.stepIndex}
          completedStepIds={engine.completedStepIds}
          status={engine.status}
        />
        <div className="flex min-w-0 flex-1 flex-col">
          {completedBefore && inProgress && engine.stepIndex === 0 && (
            <p className="border-b border-[#252923]/10 bg-[#CEDCC5]/30 px-4 py-1.5 text-xs text-[#252923]/80">
              You completed this lesson before. This is a fresh practice run.
            </p>
          )}
          <main className="flex min-h-0 flex-1 flex-col p-2">
            {renderSimulator({
              state: engine.simState,
              onAction: handleAction,
              onResetAll: () => setConfirmReset(true),
              highlightedTarget: inProgress ? pointTarget : null,
            })}
          </main>
          {inProgress ? (
            <CaptionBar
              step={step}
              stepNumber={engine.stepIndex + 1}
              stepCount={lesson.steps.length}
              voiceOn={voiceOn}
              onToggleVoice={toggleVoice}
              playKey={playKey}
              tutorPhase={tutorPhase}
              feedback={feedback}
              hint={visibleHint}
              hintLoading={hintLoading}
              onReplay={() => setEngine((prev) => triggerGhostReplay(prev))}
              onHint={() => void requestHint('requested')}
              onRestartStep={() => {
                setEngine((prev) => restartCurrentStep(prev))
                setNudge(null)
              }}
              stepEmotion={step.emotion}
            />
          ) : (
            <CompletionPanel
              lesson={lesson}
              summary={summarize(lesson, engine.simState)}
              nextLesson={nextLesson}
              courseHref={course ? `/courses/${course.id}` : null}
              onPracticeAgain={doReset}
              note={completionNote}
            />
          )}
        </div>
      </div>

      <GhostOverlay
        targetId={inProgress && tutorPhase === 'idle' ? pointTarget : null}
        action={inProgress ? pointAction : null}
        replayKey={engine.ghostDemoVersion}
        // No speech bubble beside the cursor: learners read the step in the caption bar instead.
        bubble={null}
        avoidTargetIds={inProgress ? (step.allowedTargets ?? []) : []}
        actionLabel={inProgress ? (guide ? 'open this first' : (ghostLabel?.(step) ?? null)) : null}
      />

      <TutorPanel
        getContext={getContext}
        context={buildTutorContext(engine, adapter)}
        onPhaseChange={setTutorPhase}
      />

      <ConfirmDialog
        open={confirmReset}
        title="Reset this lesson?"
        body="Everything you did in this lesson will be cleared and you’ll start again from step 1."
        confirmLabel="Reset lesson"
        onConfirm={doReset}
        onCancel={() => setConfirmReset(false)}
      />
    </div>
  )
}
