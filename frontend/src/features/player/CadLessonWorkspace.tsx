import { parseAndCheckLesson, type CadAction, type CadState } from '@sherpa/shared'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import heroLessonRaw from '../../../../content/lessons/cad-sketch-extrude.json'
import { Ecto } from '../ecto/Ecto'
import { ectoEmotion } from '../ecto/ectoEmotion'
import { GhostOverlay } from '../ecto/GhostOverlay'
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
import { cadAdapter } from '../../simulators/cad/cadAdapter'
import { CadSimulator } from '../../simulators/cad/CadSimulator'

const INACTIVITY_HINT_MS = 15_000

export function CadLessonWorkspace() {
  const checked = useMemo(() => parseAndCheckLesson(heroLessonRaw), [])

  const [engine, setEngine] = useState<LessonEngineState<CadState> | null>(() =>
    checked.ok ? createLessonEngine(checked.lesson, cadAdapter) : null,
  )

  // Inactivity hint timer (~15s without advancing)
  useEffect(() => {
    if (!engine || engine.status === 'completed' || engine.hintVisible || engine.paused) return
    const timer = window.setTimeout(() => {
      setEngine((prev) => (prev ? showStepHint(prev) : prev))
    }, INACTIVITY_HINT_MS)
    return () => window.clearTimeout(timer)
  }, [engine?.stepIndex, engine?.simState.revision, engine?.status, engine?.hintVisible, engine?.paused, engine])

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

  const step = currentStep(engine)
  const tutorContext = buildTutorContext(engine, cadAdapter)
  const highlightedTarget = engine.status === 'in_progress' ? step.target : null

  const handleAction = (action: CadAction) => {
    setEngine((prev) => (prev ? dispatchLessonAction(prev, cadAdapter, action) : prev))
  }

  const handleResetAll = () => {
    setEngine((prev) => (prev ? resetLessonEngine(prev, cadAdapter) : prev))
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#f4f2ec] text-[#252923]">
      <header className="px-4 py-2.5 bg-white border-b border-black/10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link to="/" className="font-semibold tracking-tight text-base hover:text-[#56764b]">
            Sherpa
          </Link>
          <span className="text-neutral-400">/</span>
          <h1 className="text-sm font-medium">{engine.lesson.title}</h1>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="px-2 py-1 rounded bg-[#f4f2ec] border border-black/10 font-medium">
            {engine.status === 'completed'
              ? 'Completed'
              : `Step ${engine.stepIndex + 1} of ${engine.lesson.steps.length}`}
          </span>
          <button
            type="button"
            onClick={() => setEngine((prev) => (prev ? restartCurrentStep(prev) : prev))}
            className="px-2.5 py-1 rounded border border-black/15 bg-white hover:bg-[#f4f2ec] cursor-pointer"
          >
            Restart step
          </button>
          <button
            type="button"
            onClick={handleResetAll}
            className="px-2.5 py-1 rounded border border-black/15 bg-white hover:bg-[#f4f2ec] cursor-pointer"
          >
            Reset lesson
          </button>
        </div>
      </header>

      {/* Step guidance strip */}
      <section aria-label="Lesson guidance" className="px-4 py-3 bg-white border-b border-black/10">
        {engine.status === 'completed' ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-[#56764b]">
                Lesson complete — you built a 60 × 40 × 20 mm solid block.
              </p>
              <p className="text-xs text-neutral-600">
                Orbit and inspect your part below, or reset the lesson to practice again.
              </p>
            </div>
            <button
              type="button"
              onClick={handleResetAll}
              className="px-3 py-1.5 text-xs font-medium rounded bg-[#56764b] text-white hover:bg-[#47623d] cursor-pointer"
            >
              Practice again
            </button>
          </div>
        ) : (
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
            <Ecto
              size={44}
              className="shrink-0"
              emotion={ectoEmotion({
                status: engine.status,
                hasMistake: Boolean(engine.mistakeFeedback || engine.lastValidationFailure),
                hintVisible: engine.hintVisible,
                stepEmotion: step.emotion,
              })}
            />
            <div className="space-y-1 max-w-3xl">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold">{step.title}</h2>
                <span className="text-[11px] text-neutral-500">Target: {step.target}</span>
              </div>
              <p className="text-xs text-neutral-700 leading-relaxed">{step.narration}</p>

              {(engine.mistakeFeedback || engine.lastValidationFailure) && (
                <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded px-2.5 py-1.5 mt-1">
                  {engine.mistakeFeedback ?? engine.lastValidationFailure}
                </p>
              )}

              {engine.hintVisible && (
                <p className="text-xs text-[#252923] bg-[#cedcc5]/45 border border-[#56764b]/40 rounded px-2.5 py-1.5 mt-1">
                  <strong>Hint:</strong> {step.hint}
                </p>
              )}
            </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setEngine((prev) => (prev ? triggerGhostReplay(prev) : prev))}
                className="px-3 py-1.5 text-xs font-medium rounded border border-black/15 bg-white hover:bg-[#f4f2ec] cursor-pointer"
              >
                Show me again
              </button>
              <button
                type="button"
                onClick={() => setEngine((prev) => (prev ? showStepHint(prev) : prev))}
                className="px-3 py-1.5 text-xs font-medium rounded border border-[#56764b]/40 bg-[#cedcc5]/35 hover:bg-[#cedcc5]/60 cursor-pointer"
              >
                Hint
              </button>
            </div>
          </div>
        )}
      </section>

      <main className="flex-1 min-h-0 p-3 flex flex-col">
        <CadSimulator
          state={engine.simState}
          onAction={handleAction}
          onResetAll={handleResetAll}
          highlightedTarget={highlightedTarget}
        />
      </main>

      <GhostOverlay
        targetId={highlightedTarget}
        action={engine.status === 'in_progress' ? step.ghostAction : null}
        replayKey={engine.ghostDemoVersion}
      />

      <footer className="px-4 py-1.5 text-[11px] text-neutral-500 bg-white border-t border-black/10 flex flex-wrap items-center justify-between gap-2">
        <span>Source: {engine.lesson.sources[0]?.title}</span>
        <span>
          Tutor context ready: step {tutorContext.stepIndex + 1}/{tutorContext.stepCount} · attempts:{' '}
          {tutorContext.incorrectAttempts}
        </span>
      </footer>
    </div>
  )
}
