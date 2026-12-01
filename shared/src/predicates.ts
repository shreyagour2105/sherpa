import { z } from 'zod'

/**
 * Typed declarative completion predicates.
 *
 * Predicates are evaluated against a flat, read-only map of allowlisted
 * simulator fields (see `SimulatorCapabilities.fields`) plus the list of
 * verified learner actions recorded during the current step. They are pure
 * data: no expressions, no property traversal, and never `eval`/`Function`.
 */

export const MAX_PREDICATE_DEPTH = 5
export const MAX_PREDICATE_CHILDREN = 12

export const FieldNameSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-z][a-zA-Z0-9]*(\.[a-z][a-zA-Z0-9]*)*$/, 'Field names must be dotted camelCase identifiers')

export const PrimitiveSchema = z.union([z.string().max(200), z.number().finite(), z.boolean(), z.null()])
export type Primitive = z.infer<typeof PrimitiveSchema>

export type Predicate =
  | { op: 'equals'; field: string; value: Primitive }
  | { op: 'notEquals'; field: string; value: Primitive }
  | { op: 'oneOf'; field: string; values: Primitive[] }
  | { op: 'inRange'; field: string; min: number; max: number }
  | { op: 'actionPerformed'; action: string; target?: string; minCount?: number }
  | { op: 'all'; conditions: Predicate[] }
  | { op: 'any'; conditions: Predicate[] }
  | { op: 'not'; condition: Predicate }

const ActionNameSchema = z.string().min(1).max(48).regex(/^[a-z][a-z0-9_]*$/)
const TargetIdSchema = z.string().min(1).max(80).regex(/^[a-z][a-z0-9-]*(\.[a-z0-9][a-z0-9-]*)*$/)

export const PredicateSchema: z.ZodType<Predicate> = z.lazy(() =>
  z.discriminatedUnion('op', [
    z.object({ op: z.literal('equals'), field: FieldNameSchema, value: PrimitiveSchema }).strict(),
    z.object({ op: z.literal('notEquals'), field: FieldNameSchema, value: PrimitiveSchema }).strict(),
    z
      .object({ op: z.literal('oneOf'), field: FieldNameSchema, values: z.array(PrimitiveSchema).min(1).max(20) })
      .strict(),
    z
      .object({ op: z.literal('inRange'), field: FieldNameSchema, min: z.number().finite(), max: z.number().finite() })
      .strict()
      .refine((p) => p.min <= p.max, 'inRange requires min <= max'),
    z
      .object({
        op: z.literal('actionPerformed'),
        action: ActionNameSchema,
        target: TargetIdSchema.optional(),
        minCount: z.number().int().min(1).max(20).optional(),
      })
      .strict(),
    z.object({ op: z.literal('all'), conditions: z.array(PredicateSchema).min(1).max(MAX_PREDICATE_CHILDREN) }).strict(),
    z.object({ op: z.literal('any'), conditions: z.array(PredicateSchema).min(1).max(MAX_PREDICATE_CHILDREN) }).strict(),
    z.object({ op: z.literal('not'), condition: PredicateSchema }).strict(),
  ]),
)

export function predicateDepth(predicate: Predicate): number {
  switch (predicate.op) {
    case 'all':
    case 'any':
      return 1 + Math.max(...predicate.conditions.map(predicateDepth))
    case 'not':
      return 1 + predicateDepth(predicate.condition)
    default:
      return 1
  }
}

/** Collects every field referenced by a predicate tree. */
export function predicateFields(predicate: Predicate): string[] {
  switch (predicate.op) {
    case 'all':
    case 'any':
      return predicate.conditions.flatMap(predicateFields)
    case 'not':
      return predicateFields(predicate.condition)
    case 'actionPerformed':
      return []
    default:
      return [predicate.field]
  }
}

/** Collects every leaf predicate (non-combinator) in a predicate tree. */
export function predicateLeaves(predicate: Predicate): Predicate[] {
  switch (predicate.op) {
    case 'all':
    case 'any':
      return predicate.conditions.flatMap(predicateLeaves)
    case 'not':
      return predicateLeaves(predicate.condition)
    default:
      return [predicate]
  }
}

export interface RecordedAction {
  type: string
  target: string
}

export type FieldMap = Readonly<Record<string, Primitive>>

/**
 * Evaluates a predicate. Unknown fields evaluate to `false` (never throw),
 * so a malformed or stale predicate cannot accidentally complete a step.
 */
export function evaluatePredicate(predicate: Predicate, fields: FieldMap, actions: readonly RecordedAction[]): boolean {
  // Reject over-deep trees as a whole: a depth-limited `false` nested inside
  // `not` would otherwise invert to `true`.
  if (predicateDepth(predicate) > MAX_PREDICATE_DEPTH) return false
  return evaluateNode(predicate, fields, actions)
}

function evaluateNode(predicate: Predicate, fields: FieldMap, actions: readonly RecordedAction[]): boolean {
  const has = (field: string) => Object.prototype.hasOwnProperty.call(fields, field)
  switch (predicate.op) {
    case 'equals':
      return has(predicate.field) && fields[predicate.field] === predicate.value
    case 'notEquals':
      return has(predicate.field) && fields[predicate.field] !== predicate.value
    case 'oneOf':
      return has(predicate.field) && predicate.values.includes(fields[predicate.field])
    case 'inRange': {
      if (!has(predicate.field)) return false
      const value = fields[predicate.field]
      return typeof value === 'number' && value >= predicate.min && value <= predicate.max
    }
    case 'actionPerformed': {
      const count = actions.filter(
        (a) => a.type === predicate.action && (predicate.target === undefined || a.target === predicate.target),
      ).length
      return count >= (predicate.minCount ?? 1)
    }
    case 'all':
      return predicate.conditions.every((c) => evaluateNode(c, fields, actions))
    case 'any':
      return predicate.conditions.some((c) => evaluateNode(c, fields, actions))
    case 'not':
      return !evaluateNode(predicate.condition, fields, actions)
    default:
      return false
  }
}
