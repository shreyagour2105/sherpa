import { parseAndCheckLesson, type CadAction, type CadState } from '@sherpa/shared'
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Lightbulb,
  Lock,
  Play,
  RotateCcw,
  Settings,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import heroLessonRaw from '../../../../content/lessons/cad-sketch-extrude.json'
import {
  buildTutorContext,
  continueToNextStep,
  createLessonEngine,
  currentStep,
  dispatchLessonAction,
  displayedStep,
  resetLessonEngine,
  restartCurrentStep,
  revisitStep,
  setAutoAdvance,
  showStepHint,
  triggerGhostReplay,
  type LessonEngineState,
} from '../../engine/lessonEngine'
import { speakNarration, type SpeechHandle } from '../../services/voiceController'
import { cadAdapter } from '../../simulators/cad/cadAdapter'
import { CadSimulator } from '../../simulators/cad/CadSimulator'
import type { ScreenRect } from '../../simulators/cad/CadViewport'
import { EctoAssistant } from '../ecto/EctoAssistant'
import type { EctoState } from '../ecto/EctoAvatar'
import { GhostCursorOverlay } from './GhostCursorOverlay'
import { OnboardingTour } from './OnboardingTour'
import { isOnboardingCompleted } from './onboardingStorage'

const INACTIVITY_HINT_MS = 15_000

const CONCEPTS_LEARNED = [
  '2D Sketching on Reference Planes',
  'Parametric Dimensions (60 × 40 mm)',
  'Linear Extrusion (20 mm Solid)',
  '3D Edge Selection & Filleting (R3 mm)',
]

export function CadLessonWorkspace() {
  const checked = useMemo(() => parseAndCheckLesson(heroLessonRaw), [])
  const [engine, setEngine] = useState<LessonEngineState<CadState> | null>(() =>
    checked.ok ? createLessonEngine(checked.lesson, cadAdapter, { autoAdvance: true }) : null,
  )

  const [navOpen, setNavOpen] = useState(true)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [narrationEnabled, setNarrationEnabled] = useState(false)
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  )
  const [devMode, setDevMode] = useState(false)
  const [onboardingOpen, setOnboardingOpen] = useState(() => !isOnboardingCompleted())
  const [sceneTargets, setSceneTargets] = useState<Record<string, ScreenRect>>({})
  const [ectoOverrideTarget, setEctoOverrideTarget] = useState<string | null>(null)
  const [ectoSpeaking, setEctoSpeaking] = useState(false)
  const [justCompletedStep, setJustCompletedStep] = useState<string | null>(null)

  const narrationHandle = useRef<SpeechHandle | null>(null)
  const prevStepIndex = useRef<number>(0)

  const handleSceneTargets = useCallback((rects: Record<string, ScreenRect>) => {
    setSceneTargets(rects)
  }, [])

  // Inactivity hint timer (~15s without advancing)
  useEffect(() => {
    if (!engine || engine.status === 'completed' || engine.hintVisible || engine.paused || engine.pendingContinue) return
    const timer = window.setTimeout(() => {
      setEngine((prev) => (prev ? showStepHint(prev) : prev))
    }, INACTIVITY_HINT_MS)
    return () => window.clearTimeout(timer)
  }, [
    engine?.stepIndex,
    engine?.simState.revision,
    engine?.status,
    engine?.hintVisible,
    engine?.paused,
    engine?.pendingContinue,
    engine,
  ])

  // Speak step narration when enabled & step changes
  useEffect(() => {
    if (!engine) return
    if (engine.stepIndex !== prevStepIndex.current) {
      prevStepIndex.current = engine.stepIndex
    }
    narrationHandle.current?.stop()
    if (!narrationEnabled || engine.status === 'completed') return

    const step = currentStep(engine)
    const handle = speakNarration(step.narration, { enabled: true })
    narrationHandle.current = handle
    return () => handle.stop()
  }, [engine?.stepIndex, engine?.status, narrationEnabled, engine])

  if (!checked.ok || !engine) {
    return (
      <main className="p-6 max-w-2xl mx-auto">
        <h1 className="text-lg font-semibold text-red-700">Lesson failed compatibility check</h1>
        <ul className="mt-2 list-disc pl-5 text-sm text-neutral-700">
          {!checked.ok && checked.issues.map((issue) => <li key={`${issue.path}-${issue.message}`}>{issue.message}</li>)}
        </ul>
      </main>
    )
  }

  const activeStep = currentStep(engine)
  const shownStep = displayedStep(engine)
  const isReviewingPastStep = engine.viewingStepIndex !== null
  const tutorContext = buildTutorContext(engine, cadAdapter)
  const completedCount = engine.completedStepIds.length
  const totalSteps = engine.lesson.steps.length
  const progressPct = Math.round((completedCount / totalSteps) * 100)

  const highlightedTarget =
    ectoOverrideTarget ??
    (engine.status === 'in_progress' && !isReviewingPastStep && !engine.pendingContinue ? activeStep.target : null)

  const ectoState: EctoState = ectoSpeaking
    ? 'speaking'
    : engine.status === 'completed' || justCompletedStep
      ? 'success'
      : engine.mistakeFeedback || engine.lastValidationFailure
        ? 'incorrect'
        : 'waiting'

  const handleAction = (action: CadAction) => {
    setEctoOverrideTarget(null)
    setEngine((prev) => {
      if (!prev) return prev
      const next = dispatchLessonAction(prev, cadAdapter, action)
      if (next.completedStepIds.length > prev.completedStepIds.length) {
        setJustCompletedStep(currentStep(prev).title)
        window.setTimeout(() => setJustCompletedStep(null), 2200)
      }
      return next
    })
  }

  const handleResetAll = () => {
    setEctoOverrideTarget(null)
    setJustCompletedStep(null)
    setEngine((prev) => (prev ? resetLessonEngine(prev, cadAdapter) : prev))
  }

  const handleReplayDemo = () => {
    setEngine((prev) => (prev ? triggerGhostReplay(prev) : prev))
    if (narrationEnabled) {
      narrationHandle.current?.stop()
      narrationHandle.current = speakNarration(shownStep.narration, { enabled: true })
    }
  }

  return (
    <div className="h-screen flex flex-col bg-[#f4f2ec] text-[#252923] overflow-hidden">
      {/* Compact top navigation bar */}
      <header className="px-3 py-2 bg-white border-b border-black/10 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <Link
            to="/courses"
            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded border border-black/15 bg-white hover:bg-[#f4f2ec] text-[#252923]"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Courses</span>
          </Link>
          <span className="font-semibold tracking-tight text-sm">Sherpa</span>
          <span className="text-neutral-300 hidden sm:inline">/</span>
          <nav aria-label="Breadcrumb" className="hidden sm:flex items-center gap-1.5 text-xs text-neutral-600 truncate">
            <span>3D CAD</span>
            <span className="text-neutral-300">/</span>
            <span className="font-medium text-[#252923] truncate">{engine.lesson.title}</span>
          </nav>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {/* Progress indicator */}
          <div className="flex items-center gap-2">
            <div className="w-24 h-1.5 bg-[#f4f2ec] rounded-full overflow-hidden border border-black/10">
              <div
                className="h-full bg-[#56764b] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <span className="text-xs font-medium text-neutral-700 tabular-nums">
              {completedCount}/{totalSteps}
            </span>
          </div>

          {/* Settings dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setSettingsOpen((v) => !v)}
              aria-expanded={settingsOpen}
              aria-label="Lesson settings"
              className="p-1.5 rounded border border-black/15 bg-white hover:bg-[#f4f2ec] cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" aria-hidden="true" />
            </button>

            {settingsOpen && (
              <div className="absolute right-0 mt-1.5 w-60 bg-white border border-black/15 rounded-lg shadow-lg p-3 z-50 space-y-2.5 text-xs">
                <div className="font-semibold text-[#252923]">Workspace settings</div>
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span>Voice narration</span>
                  <input
                    type="checkbox"
                    checked={narrationEnabled}
                    onChange={(e) => setNarrationEnabled(e.target.checked)}
                  />
                </label>
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span>Auto-advance steps</span>
                  <input
                    type="checkbox"
                    checked={engine.autoAdvance}
                    onChange={(e) =>
                      setEngine((prev) => (prev ? setAutoAdvance(prev, e.target.checked) : prev))
                    }
                  />
                </label>
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span>Reduced motion</span>
                  <input
                    type="checkbox"
                    checked={reducedMotion}
                    onChange={(e) => setReducedMotion(e.target.checked)}
                  />
                </label>
                <label className="flex items-center justify-between gap-2 cursor-pointer pt-1 border-t border-black/10">
                  <span className="text-neutral-500">Developer mode</span>
                  <input
                    type="checkbox"
                    checked={devMode}
                    onChange={(e) => setDevMode(e.target.checked)}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setSettingsOpen(false)
                    setOnboardingOpen(true)
                  }}
                  className="w-full px-2.5 py-1.5 text-xs font-medium rounded border border-black/15 bg-[#f4f2ec] hover:bg-[#cedcc5]/50 cursor-pointer"
                >
                  Replay welcome tour
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main workspace body: left lesson rail + central CAD area */}
      <div className="flex-1 min-h-0 flex">
        {/* Collapsible left lesson navigation rail */}
        {navOpen ? (
          <aside
            data-sherpa-target="sherpa.lesson-nav"
            aria-label="Lesson steps"
            className="w-60 shrink-0 bg-white border-r border-black/10 flex flex-col justify-between overflow-y-auto"
          >
            <div className="p-3 space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">Lesson steps</h2>
                <button
                  type="button"
                  onClick={() => setNavOpen(false)}
                  aria-label="Collapse lesson navigation"
                  className="p-1 rounded text-neutral-500 hover:text-[#252923] hover:bg-[#f4f2ec] cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>

              <ol className="space-y-1">
                {engine.lesson.steps.map((s, idx) => {
                  const isDone = engine.completedStepIds.includes(s.id)
                  const isCurrent = idx === engine.stepIndex && engine.status === 'in_progress'
                  const isViewing = idx === (engine.viewingStepIndex ?? engine.stepIndex)
                  const isLocked = idx > engine.stepIndex && engine.status !== 'completed'

                  return (
                    <li key={s.id}>
                      <button
                        type="button"
                        disabled={isLocked}
                        onClick={() => setEngine((prev) => (prev ? revisitStep(prev, idx) : prev))}
                        className={`w-full text-left px-2 py-1.5 rounded text-xs flex items-center gap-2 transition-colors ${
                          isViewing
                            ? 'bg-[#cedcc5]/55 text-[#252923] font-medium border border-[#56764b]/50'
                            : isLocked
                              ? 'text-neutral-400 cursor-not-allowed'
                              : 'hover:bg-[#f4f2ec] text-[#252923] cursor-pointer'
                        }`}
                      >
                        {isDone ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#56764b] shrink-0" aria-hidden="true" />
                        ) : isLocked ? (
                          <Lock className="w-3.5 h-3.5 text-neutral-300 shrink-0" aria-hidden="true" />
                        ) : (
                          <Circle
                            className={`w-3.5 h-3.5 shrink-0 ${isCurrent ? 'text-[#56764b]' : 'text-neutral-400'}`}
                            aria-hidden="true"
                          />
                        )}
                        <span className="truncate">
                          {idx + 1}. {s.title}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ol>
            </div>

            <div className="p-3 border-t border-black/10 space-y-1.5">
              <button
                type="button"
                onClick={() => setEngine((prev) => (prev ? restartCurrentStep(prev) : prev))}
                className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded border border-black/15 bg-white hover:bg-[#f4f2ec] cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                <span>Restart step</span>
              </button>
              <button
                type="button"
                onClick={handleResetAll}
                className="w-full px-2.5 py-1.5 text-xs rounded text-neutral-600 hover:text-[#252923] hover:bg-[#f4f2ec] cursor-pointer"
              >
                Restart lesson
              </button>
            </div>
          </aside>
        ) : (
          <div className="bg-white border-r border-black/10 p-1.5 flex flex-col items-center">
            <button
              type="button"
              data-sherpa-target="sherpa.lesson-nav"
              onClick={() => setNavOpen(true)}
              aria-label="Expand lesson navigation"
              title="Expand lesson navigation"
              className="p-1.5 rounded hover:bg-[#f4f2ec] cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Central guidance + CAD simulator */}
        <main className="flex-1 min-w-0 flex flex-col p-2.5 gap-2.5">
          {/* Compact contextual guidance bar */}
          <section
            aria-label="Step guidance"
            className="px-3.5 py-2.5 bg-white border border-black/10 rounded-lg shrink-0"
          >
            {engine.status === 'completed' && !isReviewingPastStep ? (
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#56764b]" aria-hidden="true" />
                    <h1 className="text-sm font-semibold text-[#252923]">
                      Lesson complete — 60 × 40 × 20 mm block with 3 mm fillet
                    </h1>
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {CONCEPTS_LEARNED.map((concept) => (
                      <span
                        key={concept}
                        className="text-[11px] px-2 py-0.5 rounded bg-[#cedcc5]/45 text-[#252923] border border-[#56764b]/25"
                      >
                        {concept}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setEngine((prev) => (prev ? revisitStep(prev, 0) : prev))}
                    className="px-2.5 py-1.5 text-xs font-medium rounded border border-black/15 bg-white hover:bg-[#f4f2ec] cursor-pointer"
                  >
                    Review lesson
                  </button>
                  <Link
                    to="/courses"
                    className="px-2.5 py-1.5 text-xs font-medium rounded border border-black/15 bg-white hover:bg-[#f4f2ec]"
                  >
                    Return to courses
                  </Link>
                  <button
                    type="button"
                    onClick={handleResetAll}
                    className="px-3 py-1.5 text-xs font-medium rounded bg-[#56764b] text-white hover:bg-[#47623d] cursor-pointer"
                  >
                    Practice again
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#56764b]">
                      {isReviewingPastStep
                        ? `Reviewing step ${(engine.viewingStepIndex ?? 0) + 1}`
                        : `Step ${engine.stepIndex + 1} of ${totalSteps}`}
                    </span>
                    <h1 className="text-sm font-semibold text-[#252923]">{shownStep.title}</h1>
                    {justCompletedStep && (
                      <span className="text-[11px] font-medium text-[#56764b] bg-[#cedcc5]/55 px-2 py-0.5 rounded">
                        Completed: {justCompletedStep}
                      </span>
                    )}
                    {devMode && (
                      <span className="text-[11px] font-mono text-neutral-500">[{shownStep.target}]</span>
                    )}
                  </div>

                  <p className="text-xs text-neutral-700 leading-relaxed">{shownStep.narration}</p>

                  {!isReviewingPastStep && (engine.mistakeFeedback || engine.lastValidationFailure) && (
                    <p
                      role="alert"
                      className="text-xs text-red-700 bg-red-50 border border-red-200 rounded px-2.5 py-1"
                    >
                      {engine.mistakeFeedback ?? engine.lastValidationFailure}
                    </p>
                  )}

                  {!isReviewingPastStep && engine.hintVisible && (
                    <p className="text-xs text-[#252923] bg-[#cedcc5]/40 border border-[#56764b]/35 rounded px-2.5 py-1">
                      <strong>Hint:</strong> {activeStep.hint}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {engine.stepIndex > 0 && !isReviewingPastStep && (
                    <button
                      type="button"
                      onClick={() => setEngine((prev) => (prev ? revisitStep(prev, prev.stepIndex - 1) : prev))}
                      className="px-2.5 py-1.5 text-xs font-medium rounded border border-black/15 bg-white hover:bg-[#f4f2ec] cursor-pointer"
                    >
                      Previous
                    </button>
                  )}
                  {isReviewingPastStep ? (
                    <button
                      type="button"
                      onClick={() =>
                        setEngine((prev) =>
                          prev
                            ? {
                                ...prev,
                                viewingStepIndex: null,
                              }
                            : prev,
                        )
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded bg-[#56764b] text-white hover:bg-[#47623d] cursor-pointer"
                    >
                      <span>{engine.status === 'completed' ? 'Back to summary' : 'Return to active step'}</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={handleReplayDemo}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded border border-black/15 bg-white hover:bg-[#f4f2ec] cursor-pointer"
                      >
                        <Play className="w-3 h-3" aria-hidden="true" />
                        <span>Replay demo</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEngine((prev) => (prev ? showStepHint(prev) : prev))}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded border border-[#56764b]/40 bg-[#cedcc5]/35 hover:bg-[#cedcc5]/60 cursor-pointer"
                      >
                        <Lightbulb className="w-3 h-3" aria-hidden="true" />
                        <span>Hint</span>
                      </button>
                      {engine.pendingContinue && (
                        <button
                          type="button"
                          onClick={() => setEngine((prev) => (prev ? continueToNextStep(prev) : prev))}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded bg-[#56764b] text-white hover:bg-[#47623d] cursor-pointer"
                        >
                          <span>Continue</span>
                          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}
          </section>

          <CadSimulator
            state={engine.simState}
            onAction={handleAction}
            onResetAll={handleResetAll}
            highlightedTarget={highlightedTarget}
            onSceneTargets={handleSceneTargets}
            devMode={devMode}
          />
        </main>
      </div>

      {/* Non-blocking Ghost Cursor Overlay */}
      <GhostCursorOverlay
        active={engine.status === 'in_progress' && !isReviewingPastStep && !onboardingOpen && !engine.pendingContinue}
        ghostAction={activeStep.ghostAction}
        demoVersion={engine.ghostDemoVersion}
        sceneTargets={sceneTargets}
        reducedMotion={reducedMotion}
      />

      {/* Wispr Flow-inspired First-Time Onboarding */}
      <OnboardingTour open={onboardingOpen} reducedMotion={reducedMotion} onClose={() => setOnboardingOpen(false)} />

      {/* Floating Ecto AI Assistant */}
      <EctoAssistant
        context={tutorContext}
        ectoState={ectoState}
        narrationEnabled={narrationEnabled}
        reducedMotion={reducedMotion}
        onShowMe={handleReplayDemo}
        onShowHint={() => setEngine((prev) => (prev ? showStepHint(prev) : prev))}
        onHighlightTarget={(targetId) => setEctoOverrideTarget(targetId)}
        onSpeakingChange={(speaking) => setEctoSpeaking(speaking)}
      />
    </div>
  )
}
