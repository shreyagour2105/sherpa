import type { GhostActionType, Lesson } from './lesson'
import { MAX_PREDICATE_DEPTH, predicateDepth, predicateLeaves, type Predicate, type Primitive } from './predicates'

/** Type information for an allowlisted, flat simulator field. */
export type FieldSpec =
  | { type: 'enum'; values: readonly string[]; nullable?: boolean; description: string }
  | { type: 'number'; min: number; max: number; nullable?: boolean; description: string }
  | { type: 'boolean'; description: string }
  | { type: 'string'; maxLength: number; nullable?: boolean; description: string }

export interface TargetSpec {
  id: string
  /** Human-readable label used in feedback and tutor context. */
  label: string
  /** `dom` targets carry `data-sherpa-target`; `scene` targets are projected from 3D. */
  kind: 'dom' | 'scene'
  /** Ghost demonstrations this target supports. */
  ghostActions: readonly GhostActionType[]
}

export interface SimulatorCapabilities {
  id: string
  label: string
  status: 'available' | 'in_development' | 'upcoming'
  targets: readonly TargetSpec[]
  /** Targets that are always permitted (camera, viewing) and never count as mistakes. */
  neutralTargets: readonly string[]
  /** Learner action types the simulator can verify. */
  actions: readonly string[]
  /** Flat fields that completion predicates and the tutor may read. */
  fields: Readonly<Record<string, FieldSpec>>
}

export interface CompatibilityIssue {
  path: string
  message: string
}

function valueMatchesSpec(value: Primitive, spec: FieldSpec): boolean {
  if (value === null) return spec.type !== 'boolean' && spec.nullable === true
  switch (spec.type) {
    case 'enum':
      return typeof value === 'string' && spec.values.includes(value)
    case 'number':
      return typeof value === 'number'
    case 'boolean':
      return typeof value === 'boolean'
    case 'string':
      return typeof value === 'string' && value.length <= spec.maxLength
  }
}

function checkPredicate(predicate: Predicate, caps: SimulatorCapabilities, path: string, issues: CompatibilityIssue[]) {
  if (predicateDepth(predicate) > MAX_PREDICATE_DEPTH) {
    issues.push({ path, message: `Predicate nesting exceeds ${MAX_PREDICATE_DEPTH} levels` })
  }
  const targetIds = new Set(caps.targets.map((t) => t.id))
  for (const leaf of predicateLeaves(predicate)) {
    if (leaf.op === 'actionPerformed') {
      if (!caps.actions.includes(leaf.action)) {
        issues.push({ path, message: `Unsupported action "${leaf.action}"` })
      }
      if (leaf.target !== undefined && !targetIds.has(leaf.target)) {
        issues.push({ path, message: `Unknown target "${leaf.target}"` })
      }
      continue
    }
    if (leaf.op === 'all' || leaf.op === 'any' || leaf.op === 'not') continue
    const spec = Object.prototype.hasOwnProperty.call(caps.fields, leaf.field) ? caps.fields[leaf.field] : undefined
    if (!spec) {
      issues.push({ path, message: `Unknown field "${leaf.field}"` })
      continue
    }
    if (leaf.op === 'inRange') {
      if (spec.type !== 'number') issues.push({ path, message: `inRange used on non-numeric field "${leaf.field}"` })
      continue
    }
    const values = leaf.op === 'oneOf' ? leaf.values : [leaf.value]
    for (const value of values) {
      if (!valueMatchesSpec(value, spec)) {
        issues.push({ path, message: `Value ${JSON.stringify(value)} is not valid for field "${leaf.field}"` })
      }
    }
  }
}

/**
 * Verifies that a (possibly AI-generated) lesson only uses targets, ghost
 * actions, fields and learner actions that the simulator really implements.
 */
export function validateLessonCompatibility(lesson: Lesson, caps: SimulatorCapabilities): CompatibilityIssue[] {
  const issues: CompatibilityIssue[] = []
  if (lesson.tool !== caps.id) {
    issues.push({ path: 'tool', message: `Lesson targets "${lesson.tool}" but simulator is "${caps.id}"` })
    return issues
  }
  if (caps.status !== 'available') {
    issues.push({ path: 'tool', message: `Simulator "${caps.id}" is not available yet` })
  }
  const targets = new Map(caps.targets.map((t) => [t.id, t]))
  lesson.steps.forEach((step, index) => {
    const base = `steps[${index}]`
    if (!targets.has(step.target)) issues.push({ path: `${base}.target`, message: `Unknown target "${step.target}"` })
    const ghostTarget = targets.get(step.ghostAction.target)
    if (!ghostTarget) {
      issues.push({ path: `${base}.ghostAction.target`, message: `Unknown target "${step.ghostAction.target}"` })
    } else if (!ghostTarget.ghostActions.includes(step.ghostAction.type)) {
      issues.push({
        path: `${base}.ghostAction.type`,
        message: `Target "${ghostTarget.id}" does not support "${step.ghostAction.type}" demonstrations`,
      })
    }
    step.allowedTargets?.forEach((target, i) => {
      if (!targets.has(target)) issues.push({ path: `${base}.allowedTargets[${i}]`, message: `Unknown target "${target}"` })
    })
    checkPredicate(step.completion, caps, `${base}.completion`, issues)
    step.mistakes?.forEach((rule, i) => checkPredicate(rule.when, caps, `${base}.mistakes[${i}].when`, issues))
  })
  return issues
}
