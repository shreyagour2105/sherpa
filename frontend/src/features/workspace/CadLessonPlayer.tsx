import type { CadAction, CadState, Lesson, TutorContext } from '@sherpa/shared'
import { useCallback, useEffect, useRef, useState } from 'react'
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
import { cadAdapter } from '../../simulators/cad/cadAdapter'
import { CadSimulator } from '../../simulators/cad/CadSimulator'
import { getHint } from '../../services/api'
import { courseForLesson } from '../catalogue/courses'
import { GhostOverlay } from '../ecto/GhostOverlay'
import { findLesson } from '../lessons/lessonRegistry'
import { TutorPanel } from '../tutor/TutorPanel'
import type { TutorPhase } from '../tutor/useTutor'
import { CaptionBar } from './CaptionBar'
import { completionSummary } from './completionSummary'
import { CompletionPanel } from './CompletionPanel'
import { ConfirmDialog } from './ConfirmDialog'
import { LessonRail } from './LessonRail'
import { ToolSwitcher } from './ToolSwitcher'
import { ThemeToggle } from '../theme/ThemeToggle'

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

export interface CadLessonPlayerProps {
  lesson: Lesson
  generated?: { source: 'live' | 'fallback'; model?: string }
}

function resolveActiveTarget(stepId: string, defaultTarget: string, sim: CadState): string {
  if (stepId === 'draw-rectangle' && sim.activeTool === 'rectangle' && !sim.activeSketch?.rectangle) {
    return 'cad.viewport'
  }
  if (stepId === 'apply-dimensions' && sim.activeSketch?.rectangle) {
    return sim.activeSketch.rectangle.width === 60 ? 'cad.props.height' : 'cad.props.width'
  }
  if (stepId === 'extrude-solid' && sim.mode === 'extrude' && sim.extrudeDraft) {
    if (!sim.extrudeDraft.profileId) return 'cad.props.extrude-profile'
    return sim.extrudeDraft.depth === 20 ? 'cad.props.extrude-confirm' : 'cad.props.depth'
  }
  if (stepId === 'apply-fillet' && sim.mode === 'fillet' && sim.filletDraft) {
    if (!sim.filletDraft.edgeId) return 'cad.props.fillet-edge'
    return sim.filletDraft.radius === 3 ? 'cad.props.fillet-confirm' : 'cad.props.fillet-radius'
  }
  return defaultTarget
}

export function CadLessonPlayer({ lesson, generated }: CadLessonPlayerProps) {
  const [engine, setEngine] = useState<LessonEngineState<CadState>>(() => createLessonEngine(lesson, cadAdapter))
  const [voiceOn, setVoiceOn] = useState(readVoicePref)
  const [tutorPhase, setTutorPhase] = useState<TutorPhase>('idle')
  const [confirmReset, setConfirmReset] = useState(false)
  const [hint, setHint] = useState<HintState | null>(null)
  const [hintLoading, setHintLoading] = useState(false)
  const [completedBefore] = useState(() => loadLessonProgress(lesson.id)?.status === 'completed')
  const [initialGhostVersion] = useState(() => engine.ghostDemoVersion)
  const engineRef = useRef(engine)

  useEffect(() => {
    engineRef.current = engine
  }, [engine])

  const step = currentStep(engine)
  const activeTargetId = resolveActiveTarget(step.id, step.target, engine.simState)
  const stepKey = `${lesson.id}:${engine.stepIndex}`
  const playKey = `${stepKey}:${engine.ghostDemoVersion}`
  const course = courseForLesson(lesson.id)
  const inProgress = engine.status === 'in_progress'
  const visibleHint = hint && hint.key === stepKey ? hint : null
  const feedback = inProgress ? (engine.mistakeFeedback ?? engine.lastValidationFailure) : null

  const getContext = useCallback((): TutorContext => buildTutorContext(engineRef.current, cadAdapter), [])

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

  const isPractical = lesson.id === 'cad-mounting-bracket'

  // Inactivity hint: 15 s on a step without any simulator change. Never auto-advances.
  // Disabled for practical exercises so learners work independently unless they request a hint.
  useEffect(() => {
    if (isPractical || !inProgress || visibleHint || tutorPhase !== 'idle') return
    const timer = window.setTimeout(() => void requestHint('inactivity'), INACTIVITY_HINT_MS)
    return () => window.clearTimeout(timer)
  }, [isPractical, inProgress, visibleHint, tutorPhase, engine.stepIndex, engine.simState.revision, requestHint])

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

  const handleAction = (action: CadAction) => setEngine((prev) => dispatchLessonAction(prev, cadAdapter, action))
  const doReset = () => {
    setEngine((prev) => resetLessonEngine(prev, cadAdapter))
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
    <div className="flex h-[calc(100dvh-var(--preview-banner,0px))] min-h-[560px] flex-col bg-[var(--paper)] text-[var(--ink)]">
      <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-[var(--ink)]/10 bg-[var(--surface)] px-4">
        <div className="flex min-w-0 items-center gap-2 text-sm">
          <Link to="/" className="font-serif text-lg leading-none tracking-tight hover:text-[var(--accent)]">
            Sherpa
          </Link>
          <span aria-hidden="true" className="text-[var(--ink)]/30">
            /
          </span>
          {course ? (
            <Link to={`/courses/${course.id}`} className="truncate text-[var(--ink)]/70 hover:text-[var(--accent)]">
              {course.title}
            </Link>
          ) : (
            <Link to="/generate" className="truncate text-[var(--ink)]/70 hover:text-[var(--accent)]">
              Generated lessons
            </Link>
          )}
          <span aria-hidden="true" className="text-[var(--ink)]/30">
            /
          </span>
          <h1 className="truncate font-medium">{lesson.title}</h1>
          {generated && (
            <span
              className={[
                'shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium',
                generated.source === 'live' ? 'bg-[var(--sage)] text-[var(--ink)]' : 'bg-[var(--warn-bg)] text-[var(--warn-ink)]',
              ].join(' ')}
            >
              {generated.source === 'live' ? 'Generated live by AI' : 'Offline fallback lesson'}
            </span>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <ToolSwitcher current="onshape-sim" />
          <ThemeToggle className="h-7 w-7" />
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="cursor-pointer rounded-md border border-[var(--ink)]/15 px-2.5 py-1 text-xs font-medium hover:bg-[var(--paper)]"
          >
            Reset lesson
          </button>
          <Link
            to={course ? `/courses/${course.id}` : '/courses'}
            className="rounded-md px-2.5 py-1 text-xs font-medium text-[var(--ink)]/80 hover:bg-[var(--paper)]"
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
            <p className="border-b border-[var(--ink)]/10 bg-[var(--sage)]/30 px-4 py-1.5 text-xs text-[var(--ink)]/80">
              You completed this lesson before. This is a fresh practice run.
            </p>
          )}
          <main className="sim-surface flex min-h-0 flex-1 flex-col p-2">
            <CadSimulator
              state={engine.simState}
              onAction={handleAction}
              onResetAll={() => setConfirmReset(true)}
              highlightedTarget={inProgress ? activeTargetId : null}
            />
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
                setHint(null)
              }}
              stepEmotion={step.emotion}
            />
          ) : (
            <CompletionPanel
              lesson={lesson}
              summary={completionSummary(lesson, engine.simState)}
              nextLesson={nextLesson}
              courseHref={course ? `/courses/${course.id}` : null}
              onPracticeAgain={doReset}
            />
          )}
        </div>
      </div>

      <GhostOverlay
        targetId={inProgress && tutorPhase === 'idle' && (!isPractical || engine.ghostDemoVersion > initialGhostVersion) ? activeTargetId : null}
        action={inProgress && (!isPractical || engine.ghostDemoVersion > initialGhostVersion) ? step.ghostAction : null}
        replayKey={engine.ghostDemoVersion}
        bubble={inProgress ? step.title : null}
        avoidTargetIds={inProgress ? (step.allowedTargets ?? []) : []}
      />

      <TutorPanel
        getContext={getContext}
        context={buildTutorContext(engine, cadAdapter)}
        onPhaseChange={setTutorPhase}
      />

      <ConfirmDialog
        open={confirmReset}
        title="Reset this lesson?"
        body="Your part and progress in this lesson will be cleared and you’ll start again from step 1."
        confirmLabel="Reset lesson"
        onConfirm={doReset}
        onCancel={() => setConfirmReset(false)}
      />
    </div>
  )
}
