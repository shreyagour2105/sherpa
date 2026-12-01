import type { SimulatorCapabilities } from './capabilities'
import { validateLessonCompatibility, type CompatibilityIssue } from './capabilities'
import { LessonSchema, type Lesson, type SimulatorId } from './lesson'
import { GITHUB_CAPABILITIES } from './simulators/github-sim'
import { DIGITAL_ELECTRONICS_CAPABILITIES } from './simulators/digital-electronics-sim'
import { CAD_CAPABILITIES } from './simulators/onshape-sim'
import { PRACTICE_CAPABILITIES } from './simulators/practice'

/** Capability registry. GitHub and Git simulators register here once implemented. */
export const SIMULATOR_REGISTRY: Partial<Record<SimulatorId, SimulatorCapabilities>> = {
  'onshape-sim': CAD_CAPABILITIES,
  // Added on feat/frontend-ux (Member 2). Needs team sign-off: it changes the shared contract.
  'github-sim': GITHUB_CAPABILITIES,
  // Added on exp/all-courses (Member 2): one practice simulator per course. Needs team sign-off.
  ...PRACTICE_CAPABILITIES,
  'digital-electronics-sim': DIGITAL_ELECTRONICS_CAPABILITIES,
}

export type LessonCheckResult =
  | { ok: true; lesson: Lesson }
  | { ok: false; issues: CompatibilityIssue[] }

/**
 * Full gate for any lesson (static JSON or AI-generated): schema validation
 * followed by simulator capability compatibility.
 */
export function parseAndCheckLesson(input: unknown): LessonCheckResult {
  const parsed = LessonSchema.safeParse(input)
  if (!parsed.success) {
    return {
      ok: false,
      issues: parsed.error.issues.slice(0, 30).map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
    }
  }
  const caps = SIMULATOR_REGISTRY[parsed.data.tool]
  if (!caps) {
    return { ok: false, issues: [{ path: 'tool', message: `Simulator "${parsed.data.tool}" is not implemented yet` }] }
  }
  const issues = validateLessonCompatibility(parsed.data, caps)
  return issues.length > 0 ? { ok: false, issues } : { ok: true, lesson: parsed.data }
}
