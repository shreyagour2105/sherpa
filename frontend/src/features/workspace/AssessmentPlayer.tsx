import {
  TutorContextSchema,
  type CadAction,
  type CadState,
  type DeAction,
  type GitAction,
  type GitState,
  type GithubAction,
  type GithubState,
  type OctaveAction,
  type OctaveState,
  type TutorContext,
} from '@sherpa/shared'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { checkMyWork, createAssessment, dispatchAssessmentAction, resetAssessment, type AssessmentState } from '../../engine/assessmentEngine'
import { loadLessonProgress } from '../../engine/progressStorage'
import { CadSimulator } from '../../simulators/cad/CadSimulator'
import type { DeState } from '../../simulators/digital-electronics/deAdapter'
import { DigitalElectronicsSimulator } from '../../simulators/digital-electronics/DigitalElectronicsSimulator'
import { GitWorkspace } from '../../simulators/git/GitWorkspace'
import { GithubWorkspace } from '../../simulators/github/GithubWorkspace'
import { OctaveWorkspace } from '../../simulators/octave/OctaveWorkspace'
import { courseForLesson } from '../catalogue/courses'
import { type AssessmentSpec } from '../learning/assessments'
import { labId } from '../learning/courseContents'
import { ThemeToggle } from '../theme/ThemeToggle'
import { TutorPanel } from '../tutor/TutorPanel'
import { ConfirmDialog } from './ConfirmDialog'
import type { PracticeAction, PracticeSimulatorId } from '@sherpa/shared'
import { PRACTICE_SIMS } from '../../simulators/practice/registry'
import { adapterForTool, type AnySimAction } from './simulatorAdapters'
import type { AnySimState } from './completionSummary'

/** Placed so `buildContext` can never carry step text, hints or lesson narration into a tutor request. */
function assessmentContext(spec: AssessmentSpec, state: AssessmentState<AnySimState>, fields: Record<string, string | number | boolean | null>, last: ReturnType<ReturnType<typeof adapterForTool>['getLastAction']>): TutorContext {
  const bounded: Record<string, string | number | boolean | null> = {}
  for (const key of Object.keys(fields).slice(0, 40)) bounded[key] = fields[key] ?? null
  return TutorContextSchema.parse({
    lessonId: spec.id, lessonTitle: spec.title, simulator: spec.tool,
    stepId: 'assessment', stepIndex: 0, stepCount: 1, stepTitle: '', stepNarration: '', stepHint: '', commonMistake: '',
    lessonStatus: state.status, simulatorState: bounded, lastAction: last, lastValidationFailure: null, incorrectAttempts: 0,
    assessmentMode: spec.kind,
  })
}

const KIND_LABEL = { lab: 'Challenge lab', project: 'Final project' } as const

export function AssessmentPlayer({ spec }: { spec: AssessmentSpec }) {
  const practiceSim = PRACTICE_SIMS[spec.tool as PracticeSimulatorId]
  const adapter = adapterForTool(spec.tool, spec.scenario ?? spec.id)
  const persistAs = labId(spec.id)
  const course = courseForLesson(spec.id)
  const [state, setState] = useState<AssessmentState<AnySimState>>(() => createAssessment(spec.id, adapter))
  const [confirmReset, setConfirmReset] = useState(false)
  const [briefOpen, setBriefOpen] = useState(true)
  const [completedBefore] = useState(() => loadLessonProgress(persistAs)?.status === 'completed')
  const stateRef = useRef(state)
  // Entering an assessment cancels any spoken instruction still playing from a guided lesson.
  useEffect(() => {
    if (typeof window !== 'undefined') window.speechSynthesis?.cancel()
    document.querySelectorAll('audio').forEach((a) => a.pause())
  }, [])
  useEffect(() => {
    stateRef.current = state
  }, [state])

  const getContext = useCallback(
    () => assessmentContext(spec, stateRef.current, adapter.getFields(stateRef.current.simState), adapter.getLastAction(stateRef.current.simState)),
    [spec, adapter],
  )
  const context = useMemo(
    () => assessmentContext(spec, state, adapter.getFields(state.simState), adapter.getLastAction(state.simState)),
    [spec, adapter, state],
  )

  const onAction = (action: AnySimAction) => setState((prev) => dispatchAssessmentAction(prev, adapter, spec.requirements, action))
  const doCheck = () => setState((prev) => checkMyWork(prev, adapter, spec.requirements, persistAs))
  const doReset = () => {
    setState((prev) => resetAssessment(prev, adapter))
    setConfirmReset(false)
  }

  const passedCount = state.results?.filter((r) => r.passed).length ?? 0
  const done = state.status === 'completed'
  const courseHref = course ? `/courses/${course.id}` : '/courses'
  const sim = state.simState

  return (
    <div className="flex h-[calc(100dvh-var(--preview-banner,0px))] min-h-[560px] flex-col bg-[var(--paper)] text-[var(--ink)]">
      <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-[var(--ink)]/10 bg-[var(--surface)] px-4">
        <div className="flex min-w-0 items-center gap-2 text-sm">
          <Link to="/" className="font-serif text-lg leading-none tracking-tight hover:text-[var(--accent)]">Sherpa</Link>
          <span aria-hidden="true" className="text-[var(--ink)]/30">/</span>
          <Link to={courseHref} className="truncate text-[var(--ink)]/70 hover:text-[var(--accent)]">{course?.title ?? 'Courses'}</Link>
          <span aria-hidden="true" className="text-[var(--ink)]/30">/</span>
          <h1 className="truncate font-medium">{spec.title}</h1>
          <span className="shrink-0 rounded bg-[var(--warn-bg)] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--warn-ink)]">{KIND_LABEL[spec.kind]}</span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <ThemeToggle className="h-7 w-7" />
          <button type="button" onClick={() => setConfirmReset(true)} className="cursor-pointer rounded-md border border-[var(--ink)]/15 px-2.5 py-1 text-xs font-medium hover:bg-[var(--paper)]">Start over</button>
          <Link to={courseHref} className="rounded-md px-2.5 py-1 text-xs font-medium text-[var(--ink)]/80 hover:bg-[var(--paper)]">Exit</Link>
        </div>
      </header>

      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {state.results ? (done ? 'All requirements passed.' : `${passedCount} of ${spec.requirements.length} requirements passed.`) : ''}
      </p>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <main className="sim-surface flex min-h-[320px] min-w-0 flex-1 flex-col p-2" data-testid="assessment-sim">
          {spec.tool === 'onshape-sim' && <CadSimulator state={sim as CadState} onAction={(a: CadAction) => onAction(a)} onResetAll={() => setConfirmReset(true)} highlightedTarget={null} />}
          {spec.tool === 'github-sim' && <GithubWorkspace state={sim as GithubState} onAction={(a: GithubAction) => onAction(a)} onResetAll={() => setConfirmReset(true)} highlightedTarget={null} />}
          {spec.tool === 'git-sim' && <GitWorkspace state={sim as GitState} onAction={(a: GitAction) => onAction(a)} onResetAll={() => setConfirmReset(true)} highlightedTarget={null} />}
          {spec.tool === 'octave-sim' && <OctaveWorkspace state={sim as OctaveState} onAction={(a: OctaveAction) => onAction(a)} onResetAll={() => setConfirmReset(true)} highlightedTarget={null} />}
          {practiceSim && <practiceSim.View state={sim as never} onAction={(a: PracticeAction) => onAction(a as never)} highlightedTarget={null} />}
          {spec.tool === 'digital-electronics-sim' && <DigitalElectronicsSimulator state={sim as DeState} onAction={(a: DeAction) => onAction(a)} onResetAll={() => setConfirmReset(true)} highlightedTarget={null} />}
        </main>

        <aside aria-label="Assessment brief" className="flex max-h-[45dvh] w-full shrink-0 flex-col overflow-y-auto border-t border-[var(--ink)]/10 bg-[var(--surface)] lg:max-h-none lg:w-[22rem] lg:border-l lg:border-t-0">
          <div className="flex items-center justify-between px-4 pt-3">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--ink)]/70">Brief</h2>
            <button type="button" aria-expanded={briefOpen} onClick={() => setBriefOpen((o) => !o)} className="cursor-pointer rounded px-2 py-0.5 text-xs text-[var(--ink)]/75 hover:bg-[var(--paper)] lg:hidden">{briefOpen ? 'Hide' : 'Show'}</button>
          </div>
          {briefOpen && (
            <div className="space-y-4 px-4 pb-3 pt-1 text-sm">
              {completedBefore && !done && <p className="rounded bg-[var(--sage)]/30 px-2 py-1 text-xs">You passed this before. This is a fresh attempt.</p>}
              <p className="leading-relaxed">{spec.brief}</p>
              <Section title="Objectives" items={spec.objectives} />
              <Section title="Required deliverables" items={spec.deliverables} />
              <Section title="Available tools" items={spec.tools} />
              <Section title="Assessment criteria" items={spec.criteria} />
            </div>
          )}
          <div className="mt-auto border-t border-[var(--ink)]/10 px-4 py-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--ink)]/70">Progress checklist</h3>
            <ul className="mt-2 space-y-1.5 text-sm">
              {spec.requirements.map((r) => {
                const res = state.results?.find((x) => x.id === r.id)
                return (
                  <li key={r.id} className="flex items-start gap-2">
                    <span aria-hidden="true" className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] ${res ? (res.passed ? 'bg-[var(--accent)] text-[var(--on-accent)]' : 'border border-[var(--warn-ink)] text-[var(--warn-ink)]') : 'border border-[var(--ink)]/30'}`}>{res ? (res.passed ? '✓' : '×') : ''}</span>
                    <span>
                      {r.text}
                      <span className="sr-only">{res ? (res.passed ? ': passed' : ': not met yet') : ': not checked yet'}</span>
                      {res && !res.passed && <span aria-hidden="true" className="ml-1 text-xs text-[var(--warn-ink)]">not met yet</span>}
                    </span>
                  </li>
                )
              })}
            </ul>
            {done ? (
              <div className="mt-3 space-y-2">
                <p className="text-sm font-medium">All requirements passed. This is saved to My learning.</p>
                <Link to={courseHref} className="inline-block rounded-md bg-[var(--ink)] px-3 py-1.5 text-sm font-medium text-[var(--paper)] hover:bg-[var(--ink-hover)]">Back to the course</Link>
              </div>
            ) : (
              <button type="button" onClick={doCheck} className="mt-3 w-full cursor-pointer rounded-md bg-[var(--ink)] px-3 py-2 text-sm font-medium text-[var(--paper)] hover:bg-[var(--ink-hover)]">Check My Work</button>
            )}
            {state.results && !done && <p className="mt-2 text-xs text-[var(--ink)]/75">{passedCount} of {spec.requirements.length} requirements met. Change your work and check again.</p>}
          </div>
        </aside>
      </div>

      <TutorPanel getContext={getContext} context={context} onPhaseChange={() => undefined} />

      <ConfirmDialog open={confirmReset} title="Start over?" body="Your model or workspace will be cleared and this attempt starts again." confirmLabel="Start over" onConfirm={doReset} onCancel={() => setConfirmReset(false)} />
    </div>
  )
}

function Section({ title, items }: { title: string; items: string[] }) {
  return (
    <section>
      <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--ink)]/70">{title}</h3>
      <ul className="mt-1 list-disc space-y-0.5 pl-5">{items.map((i) => <li key={i}>{i}</li>)}</ul>
    </section>
  )
}
