import type {
  CadAction,
  CadState,
  DeAction,
  GhostAction,
  GitAction,
  GitState,
  GithubAction,
  GithubState,
  Lesson,
  LessonStep,
  OctaveAction,
  OctaveState,
  PracticeAction,
  TutorContext,
} from '@sherpa/shared'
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
import { CadSimulator } from '../../simulators/cad/CadSimulator'
import { type DeState } from '../../simulators/digital-electronics/deAdapter'
import { DigitalElectronicsSimulator } from '../../simulators/digital-electronics/DigitalElectronicsSimulator'
import { GitWorkspace } from '../../simulators/git/GitWorkspace'
import { GithubWorkspace } from '../../simulators/github/GithubWorkspace'
import { OctaveWorkspace } from '../../simulators/octave/OctaveWorkspace'
import { getHint } from '../../services/api'
import { courseForLesson } from '../catalogue/courses'
import { GhostOverlay } from '../ecto/GhostOverlay'
import { findLesson } from '../lessons/lessonRegistry'
import { TutorPanel } from '../tutor/TutorPanel'
import type { TutorPhase } from '../tutor/useTutor'
import { CaptionBar } from './CaptionBar'
import { completionSummary, type AnySimState } from './completionSummary'
import { CompletionPanel } from './CompletionPanel'
import { ConfirmDialog } from './ConfirmDialog'
import { LessonRail } from './LessonRail'
import { ToolSwitcher } from './ToolSwitcher'
import { adapterForTool, type AnySimAction } from './simulatorAdapters'
import { ThemeToggle } from '../theme/ThemeToggle'
import { CourseContentsMenu } from '../learning/CourseContentsMenu'

const INACTIVITY_HINT_MS = 15_000
const VOICE_KEY = 'sherpa.voice'

const PRACTICAL_LESSONS = new Set(['cad-mounting-bracket', 'git-workflow-challenge', 'octave-signal-project'])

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

export interface LessonPlayerProps {
  lesson: Lesson
  generated?: { source: 'live' | 'fallback'; model?: string }
  /**
   * 'lab': independent mode for challenge labs and final projects. The step list becomes a task
   * list, there are no automatic demonstrations, and Hint escalates: a nudge, then the clue,
   * then a demonstration.
   */
  mode?: 'guided' | 'lab'
  /** The reviewed lesson a lab is built from, for course navigation. Defaults to lesson.id. */
  baseLessonId?: string
  labKind?: 'lab' | 'project'
  /** Optional per-course practice simulator wiring for tools without a dedicated adapter. */
  practice?: {
    adapter: SimulatorAdapter<AnySimState, AnySimAction>
    renderSimulator: (props: {
      state: AnySimState
      onAction: (action: PracticeAction) => void
      onResetAll: () => void
      highlightedTarget: string | null
    }) => ReactNode
    summarize: (lesson: Lesson, state: AnySimState) => string
    guideTarget?: (step: LessonStep, state: AnySimState) => { target: string; action: GhostAction } | null
  }
}

function resolveActiveTarget(stepId: string, defaultTarget: string, sim: AnySimState): string {
  if ('activeSketch' in sim) {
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
  }
  return defaultTarget
}


export function LessonPlayer({ lesson, generated, mode = 'guided', baseLessonId, labKind = 'lab', practice }: LessonPlayerProps) {
  const isLab = mode === 'lab'
  const adapter = practice?.adapter ?? adapterForTool(lesson.tool)
  const [engine, setEngine] = useState<LessonEngineState<AnySimState>>(() => createLessonEngine(lesson, adapter))
  const [voiceOn, setVoiceOn] = useState(readVoicePref)
  const [tutorPhase, setTutorPhase] = useState<TutorPhase>('idle')
  const [confirmReset, setConfirmReset] = useState(false)
  const [hint, setHint] = useState<HintState | null>(null)
  const [hintLoading, setHintLoading] = useState(false)
  const [labHintLevel, setLabHintLevel] = useState<{ key: string; level: number }>({ key: '', level: 0 })
  const [completedBefore] = useState(() => loadLessonProgress(lesson.id)?.status === 'completed')
  const [initialGhostVersion] = useState(() => engine.ghostDemoVersion)
  const engineRef = useRef(engine)

  useEffect(() => {
    engineRef.current = engine
  }, [engine])

  const step = currentStep(engine)
  const inProgress = engine.status === 'in_progress'
  const guide = inProgress ? (practice?.guideTarget?.(step, engine.simState) ?? null) : null
  const activeTargetId = guide?.target ?? resolveActiveTarget(step.id, step.target, engine.simState)
  const stepKey = `${lesson.id}:${engine.stepIndex}`
  const playKey = `${stepKey}:${engine.ghostDemoVersion}`
  const course = courseForLesson(baseLessonId ?? lesson.id)
  const visibleHint = hint && hint.key === stepKey ? hint : null
  const feedback = inProgress ? (engine.mistakeFeedback ?? engine.lastValidationFailure) : null

  const getContext = useCallback((): TutorContext => buildTutorContext(engineRef.current, adapter), [adapter])

  const requestHint = useCallback(
    async (reason: 'requested' | 'inactivity') => {
      const key = `${engineRef.current.lesson.id}:${engineRef.current.stepIndex}`
      const fallback = currentStep(engineRef.current).hint
      if (isLab) {
        // Progressive hints: nudge → clue → demonstration. Never automatic in a lab.
        if (reason !== 'requested') return
        const st = currentStep(engineRef.current)
        const level = (labHintLevel.key === key ? labHintLevel.level : 0) + 1
        setLabHintLevel({ key, level })
        if (level === 1) {
          setHint({ key, text: `Nudge (1 of 3): focus on “${st.title}”.${st.commonMistake ? ` A common slip here: ${st.commonMistake}` : ''}`, source: 'lesson' })
        } else if (level === 2) {
          setHint({ key, text: `Clue (2 of 3): ${st.hint}`, source: 'lesson' })
        } else {
          setHint({ key, text: `Demonstration (3 of 3): watch, then try it yourself. ${st.hint}`, source: 'lesson' })
          setEngine((prev) => triggerGhostReplay(showStepHint(prev)))
        }
        return
      }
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
    [getContext, isLab, labHintLevel],
  )

  const isPractical = isLab || PRACTICAL_LESSONS.has(lesson.id)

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

  const handleAction = (action: AnySimAction) => setEngine((prev) => dispatchLessonAction(prev, adapter, action))
  const doReset = () => {
    setEngine((prev) => resetLessonEngine(prev, adapter))
    setHint(null)
    setConfirmReset(false)
  }

  const lessonIds = isLab ? [] : (course?.lessonIds ?? [])
  const nextId = lessonIds[lessonIds.indexOf(lesson.id) + 1]
  const nextLookup = nextId ? findLesson(nextId) : null
  const nextLesson = nextLookup && nextLookup.kind !== 'missing' ? { id: nextId, title: nextLookup.lesson.title } : null

  const announcement = inProgress
    ? `Step ${engine.stepIndex + 1} of ${lesson.steps.length}: ${step.title}`
    : `All ${lesson.steps.length} steps done. Well done — ${lesson.title} is finished.`

  const highlighted = inProgress ? activeTargetId : null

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
          {isLab && (
            <span className="shrink-0 rounded bg-[var(--warn-bg)] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--warn-ink)]">
              {labKind === 'project' ? 'Final project' : 'Challenge lab'}
            </span>
          )}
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
          {course && <CourseContentsMenu course={course} currentId={lesson.id} />}
          <ToolSwitcher current={lesson.tool} />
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
            {practice &&
              practice.renderSimulator({
                state: engine.simState,
                onAction: (action) => handleAction(action as unknown as AnySimAction),
                onResetAll: () => setConfirmReset(true),
                highlightedTarget: highlighted,
              })}
            {!practice && lesson.tool === 'onshape-sim' && (
              <CadSimulator
                state={engine.simState as CadState}
                onAction={(a: CadAction) => handleAction(a)}
                onResetAll={() => setConfirmReset(true)}
                highlightedTarget={highlighted}
              />
            )}
            {!practice && lesson.tool === 'github-sim' && (
              <GithubWorkspace
                state={engine.simState as GithubState}
                onAction={(a: GithubAction) => handleAction(a)}
                onResetAll={() => setConfirmReset(true)}
                highlightedTarget={highlighted}
              />
            )}
            {!practice && lesson.tool === 'git-sim' && (
              <GitWorkspace
                state={engine.simState as GitState}
                onAction={(a: GitAction) => handleAction(a)}
                onResetAll={() => setConfirmReset(true)}
                highlightedTarget={highlighted}
              />
            )}
            {!practice && lesson.tool === 'octave-sim' && (
              <OctaveWorkspace
                state={engine.simState as OctaveState}
                onAction={(a: OctaveAction) => handleAction(a)}
                onResetAll={() => setConfirmReset(true)}
                highlightedTarget={highlighted}
              />
            )}
            {!practice && lesson.tool === 'digital-electronics-sim' && (
              <DigitalElectronicsSimulator
                state={engine.simState as DeState}
                onAction={(a: DeAction) => handleAction(a)}
                onResetAll={() => setConfirmReset(true)}
                highlightedTarget={highlighted}
              />
            )}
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
              summary={practice ? practice.summarize(lesson, engine.simState) : completionSummary(lesson, engine.simState)}
              {...(isLab ? { note: 'Completed without step-by-step guidance. It’s saved in My learning with its badge.' } : {})}
              nextLesson={nextLesson}
              courseHref={course ? `/courses/${course.id}` : null}
              onPracticeAgain={doReset}
            />
          )}
        </div>
      </div>

      <GhostOverlay
        targetId={inProgress && tutorPhase === 'idle' && (!isPractical || engine.ghostDemoVersion > initialGhostVersion) ? activeTargetId : null}
        action={inProgress && (!isPractical || engine.ghostDemoVersion > initialGhostVersion) ? (guide?.action ?? step.ghostAction) : null}
        replayKey={engine.ghostDemoVersion}
        bubble={inProgress ? step.title : null}
        actionLabel={inProgress && guide ? 'open this first' : null}
        avoidTargetIds={inProgress ? (step.allowedTargets ?? []) : []}
      />

      <TutorPanel
        getContext={getContext}
        context={buildTutorContext(engine, adapter)}
        onPhaseChange={setTutorPhase}
      />

      <ConfirmDialog
        open={confirmReset}
        title="Reset this lesson?"
        body="Your progress in this lesson will be cleared and you’ll start again from step 1."
        confirmLabel="Reset lesson"
        onConfirm={doReset}
        onCancel={() => setConfirmReset(false)}
      />
    </div>
  )
}
