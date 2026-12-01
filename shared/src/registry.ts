import type { SimulatorCapabilities } from './capabilities'
import { validateLessonCompatibility, type CompatibilityIssue } from './capabilities'
import { LessonSchema, type Lesson, type SimulatorId } from './lesson'
import { ARDUINO_CAPABILITIES } from './simulators/arduino-sim'
import { DIGITAL_ELECTRONICS_CAPABILITIES } from './simulators/digital-electronics-sim'
import { CAD_CAPABILITIES } from './simulators/onshape-sim'
import { GITHUB_CAPABILITIES } from './simulators/github-sim'
import { GIT_CAPABILITIES } from './simulators/git-sim'
import { OCTAVE_CAPABILITIES } from './simulators/octave-sim'
import { PRACTICE_CAPABILITIES } from './simulators/practice'

/** Capability registry for all implemented Sherpa simulators. */
export const SIMULATOR_REGISTRY: Partial<Record<SimulatorId, SimulatorCapabilities>> = {
  // The lightweight per-course practice simulators (Python, C, KiCad, Linux,
  // Web, Security and Blender). The richer dedicated simulators below win for
  // the ids they share (Git, Octave and Arduino).
  ...PRACTICE_CAPABILITIES,
  'onshape-sim': CAD_CAPABILITIES,
  'github-sim': GITHUB_CAPABILITIES,
  'git-sim': GIT_CAPABILITIES,
  'octave-sim': OCTAVE_CAPABILITIES,
  'digital-electronics-sim': DIGITAL_ELECTRONICS_CAPABILITIES,
  'arduino-sim': ARDUINO_CAPABILITIES,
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
