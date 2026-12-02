/**
 * Independent-assessment rules, shared by the backend tutor routes and the browser.
 *
 * Challenge labs and final projects test what the learner can do alone. Ecto may still explain
 * interface controls and technical errors there, but never the solution. The checks below are
 * enforced where tutor requests are handled, not just by hiding buttons.
 */
export const ASSESSMENT_MODES = ['lab', 'project'] as const
export type AssessmentMode = (typeof ASSESSMENT_MODES)[number]

/** Wording that asks Ecto to solve, sequence or reveal part of an assessment task. */
const SOLUTION_SEEKING =
  /\b(solutions?|answers?|solve (it|this)|do it for me|show me how|walk me through|step[- ]by[- ]step|what (should|do|can) i (do|type|click|use|write|press|enter)|what(?:'s| is) (the )?(next|first|last) (step|thing|move)|next step|how (do|can|should|would) i (build|make|create|complete|finish|pass|construct|model|design|wire|merge|commit|branch|compute|calculate)|tell me (what|which|how|the)|which (gates?|commands?|tools?|buttons?|functions?|values?|numbers?) (should|do|would|to) (i )?(use|pick|choose|click|type)|give me the (code|command|steps|circuit|values|numbers)|hints?|i(?:'m| am) stuck|just tell me)\b/i

export const ASSESSMENT_REFUSAL =
  'This is an independent assessment, so I can’t tell you what to do or hint at the solution. I can explain what a control does or what an error message means. Use Check My Work to see which requirements pass.'

export const ASSESSMENT_NO_MATCH =
  'I can explain interface controls and technical errors here, but I don’t have a reviewed answer for that. Ask what a button does, or paste the error text you’re seeing.'

export const ASSESSMENT_HINT_OFF =
  'Hints are turned off in challenge labs and final projects. Use Check My Work to see which requirements pass, then decide what to change.'

/** Returns the refusal text when the question asks for help solving the task, otherwise null. */
export function assessmentGuard(question: string): string | null {
  return SOLUTION_SEEKING.test(question) ? ASSESSMENT_REFUSAL : null
}

/**
 * Trusted assessment definitions. The server decides whether a tutor request belongs to an independent
 * assessment from the activity id, so a client that omits or falsifies `assessmentMode` still gets the
 * assessment rules. A frontend test keeps this list identical to the activities the app defines.
 */
export const ASSESSMENT_ACTIVITIES: Record<string, AssessmentMode> = {
  'cad-build-to-spec': 'lab', 'cad-mounting-bracket': 'project', 'cad-name-tag': 'project', 'cad-independent-challenge': 'project',
  'git-branching': 'lab', 'git-workflow-challenge': 'project', 'github-first-pr': 'lab', 'github-merge-pr': 'project',
  'octave-linear-equations': 'lab', 'octave-signal-project': 'project',
  'linux-tidy-home': 'lab', 'linux-log-triage': 'project', 'python-sensor-readings': 'lab', 'python-unit-converter': 'project',
  'c-repair-program': 'lab', 'c-accurate-average': 'project', 'arduino-signal-lamp': 'lab', 'arduino-dial-monitor': 'project',
  'kicad-led-circuit': 'lab', 'kicad-board-handoff': 'project', 'web-profile-page': 'lab', 'web-like-counter': 'project',
  'security-fix-login': 'lab', 'security-harden-passwords': 'project', 'blender-scene-layout': 'lab', 'blender-product-shot': 'project',
}

/** The assessment mode for an activity id (with or without the `lab-` progress prefix), or undefined for ordinary lessons. */
export function trustedAssessmentMode(lessonId: string): AssessmentMode | undefined {
  return ASSESSMENT_ACTIVITIES[lessonId.replace(/^lab-/, '')]
}
