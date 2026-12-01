import { CAD_TARGET_IDS as T, diagnoseSimulatorIssue, isChallengeOrAssessmentContext, type TutorContext } from '@sherpa/shared'

export interface DeterministicHint {
  hint: string
  suggestedTarget?: string
  ruleId: string
}

const EXTRUDE_TARGETS = new Set<string>([T.toolbarExtrude, T.propsDepth, T.propsExtrudeProfile, T.propsExtrudeConfirm])

/** State-based prerequisite rules for the CAD simulator, using its allowlisted flat fields. */
function cadPrerequisite(ctx: TutorContext, stepTarget: string | undefined): DeterministicHint | undefined {
  const s = ctx.simulatorState
  if (s.mode === 'sketch' && (s['sketch.plane'] === null || s['sketch.plane'] === undefined)) {
    return { ruleId: 'cad.pickPlane', hint: 'Pick a plane to sketch on first — click the Top plane.', suggestedTarget: T.treePlaneTop }
  }
  if (s['extrude.active'] === true && s['extrude.profileSelected'] === false) {
    return { ruleId: 'cad.selectProfile', hint: 'Select the sketch profile you want to extrude.', suggestedTarget: T.viewportProfile }
  }
  if (s['extrude.active'] === true && typeof s['extrude.depth'] === 'number' && s['extrude.depth'] <= 0) {
    return { ruleId: 'cad.positiveDepth', hint: 'Enter a positive extrusion depth, for example 20 mm.', suggestedTarget: T.propsDepth }
  }
  if (stepTarget && EXTRUDE_TARGETS.has(stepTarget) && s['profile.count'] === 0) {
    return s.mode === 'sketch'
      ? { ruleId: 'cad.finishSketch', hint: 'Complete the sketch before extruding — click Finish sketch.', suggestedTarget: T.toolbarFinishSketch }
      : { ruleId: 'cad.needProfile', hint: 'You need a finished sketch to extrude. Start with Sketch.', suggestedTarget: T.toolbarSketch }
  }
  return undefined
}

/** State-based prerequisite rules for Digital Electronics, using its allowlisted flat fields. */
function dePrerequisite(ctx: TutorContext, stepTarget: string | undefined): DeterministicHint | undefined {
  const s = ctx.simulatorState
  if (s['circuit.valid'] === false) {
    return { ruleId: 'de.invalidCircuit', hint: 'Check that your gate and inputs are connected and valid before evaluating.', suggestedTarget: stepTarget }
  }
  if (s.mode === 'single-gate' && s['gate.type'] === 'AND' && s['output.value'] === 0 && (s['input.a'] === 0 || s['input.b'] === 0) && stepTarget === 'de.output.value') {
    return { ruleId: 'de.andNeedsBothHigh', hint: 'An AND gate outputs 1 only when both Input A and Input B are 1.', suggestedTarget: 'de.input.a' }
  }
  if (stepTarget === 'de.truth-table.generate' && s['truthTable.generated'] === false) {
    return { ruleId: 'de.generateTruthTable', hint: 'Click Generate Truth Table to inspect every input combination.', suggestedTarget: 'de.truth-table.generate' }
  }
  return undefined
}

/** State-based prerequisite rules for Git Fundamentals. */
function gitPrerequisite(ctx: TutorContext, stepTarget: string | undefined): DeterministicHint | undefined {
  const s = ctx.simulatorState
  if (s.initialized === false && stepTarget && stepTarget !== 'git.terminal.input') {
    return { ruleId: 'git.initRequired', hint: 'Initialize the repository with `git init` in the terminal first.', suggestedTarget: 'git.terminal.input' }
  }
  if (stepTarget?.includes('commit') && s['staged.count'] === 0) {
    return { ruleId: 'git.stageFirst', hint: 'Stage your changes with `git add` before running `git commit`.', suggestedTarget: 'git.terminal.input' }
  }
  return undefined
}

/** State-based prerequisite rules for GitHub Essentials. */
function githubPrerequisite(ctx: TutorContext, stepTarget: string | undefined): DeterministicHint | undefined {
  const s = ctx.simulatorState
  if (stepTarget === 'github.pr.merge' && s['pr.open'] === false) {
    return { ruleId: 'github.openPrFirst', hint: 'Open a pull request from your branch before attempting to merge.', suggestedTarget: 'github.pr.new' }
  }
  return undefined
}

/** State-based prerequisite rules for MATLAB / GNU Octave. */
function octavePrerequisite(ctx: TutorContext, stepTarget: string | undefined): DeterministicHint | undefined {
  const s = ctx.simulatorState
  if (s['command.count'] === 0 && stepTarget === 'octave.command.input') {
    return { ruleId: 'octave.runCommand', hint: 'Type your expression in the command window and press Enter to evaluate it.', suggestedTarget: 'octave.command.input' }
  }
  return undefined
}

/**
 * Reviewed hint without any AI call, or undefined if the reviewed hints are exhausted.
 * Order: simulator's own failure message → state prerequisites → step hint → common mistake.
 */
export function deterministicHint(ctx: TutorContext, stepTarget: string | undefined): DeterministicHint | undefined {
  if (ctx.lastAction && !ctx.lastAction.ok && ctx.lastAction.message) {
    return { ruleId: 'sim.lastActionFeedback', hint: ctx.lastAction.message }
  }
  if (ctx.lastValidationFailure) return { ruleId: 'sim.validationFailure', hint: ctx.lastValidationFailure }
  let pre: DeterministicHint | undefined
  if (ctx.simulator === 'onshape-sim') pre = cadPrerequisite(ctx, stepTarget)
  else if (ctx.simulator === 'digital-electronics-sim') pre = dePrerequisite(ctx, stepTarget)
  else if (ctx.simulator === 'git-sim') pre = gitPrerequisite(ctx, stepTarget)
  else if (ctx.simulator === 'github-sim') pre = githubPrerequisite(ctx, stepTarget)
  else if (ctx.simulator === 'octave-sim') pre = octavePrerequisite(ctx, stepTarget)
  if (pre) return pre
  if (ctx.incorrectAttempts < 2) {
    const diag = diagnoseSimulatorIssue('why is this not working', ctx, stepTarget)
    if (diag && !isChallengeOrAssessmentContext(ctx)) {
      return { ruleId: 'sim.diagnosis', hint: diag.explanation.slice(0, 600), suggestedTarget: diag.suggestedTarget }
    }
  }
  if (ctx.incorrectAttempts === 0) return { ruleId: 'step.hint', hint: ctx.stepHint, suggestedTarget: stepTarget }
  if (ctx.incorrectAttempts === 1) return { ruleId: 'step.commonMistake', hint: `Watch out: ${ctx.commonMistake}`.slice(0, 600), suggestedTarget: stepTarget }
  return undefined
}
