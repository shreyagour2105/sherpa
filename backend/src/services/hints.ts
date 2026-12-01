import { CAD_TARGET_IDS as T, type TutorContext } from '@sherpa/shared'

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

/**
 * Reviewed hint without any AI call, or undefined if the reviewed hints are exhausted.
 * Order: simulator's own failure message → state prerequisites → step hint → common mistake.
 */
export function deterministicHint(ctx: TutorContext, stepTarget: string | undefined): DeterministicHint | undefined {
  if (ctx.lastAction && !ctx.lastAction.ok && ctx.lastAction.message) {
    return { ruleId: 'sim.lastActionFeedback', hint: ctx.lastAction.message }
  }
  if (ctx.lastValidationFailure) return { ruleId: 'sim.validationFailure', hint: ctx.lastValidationFailure }
  const pre = ctx.simulator === 'onshape-sim' ? cadPrerequisite(ctx, stepTarget) : undefined
  if (pre) return pre
  if (ctx.incorrectAttempts === 0) return { ruleId: 'step.hint', hint: ctx.stepHint, suggestedTarget: stepTarget }
  if (ctx.incorrectAttempts === 1) return { ruleId: 'step.commonMistake', hint: `Watch out: ${ctx.commonMistake}`.slice(0, 600), suggestedTarget: stepTarget }
  return undefined
}
