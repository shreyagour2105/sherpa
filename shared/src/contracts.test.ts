import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  CAD_CAPABILITIES,
  LessonSchema,
  PredicateSchema,
  evaluatePredicate,
  parseAndCheckLesson,
  validateLessonCompatibility,
  type Lesson,
  type Predicate,
} from './index'

const heroLesson = JSON.parse(
  readFileSync(new URL('../../content/lessons/cad-sketch-extrude.json', import.meta.url), 'utf8'),
) as unknown

const clone = <T>(value: T): T => structuredClone(value)

describe('evaluatePredicate', () => {
  const fields = { mode: 'sketch', 'sketch.plane': 'top', 'profile.width': 60, 'sketch.active': true }

  it('evaluates equality, ranges, sets and combinators', () => {
    const p: Predicate = {
      op: 'all',
      conditions: [
        { op: 'equals', field: 'mode', value: 'sketch' },
        { op: 'inRange', field: 'profile.width', min: 59, max: 61 },
        { op: 'oneOf', field: 'sketch.plane', values: ['top', 'front'] },
        { op: 'not', condition: { op: 'equals', field: 'sketch.active', value: false } },
        { op: 'any', conditions: [{ op: 'notEquals', field: 'mode', value: 'part' }] },
      ],
    }
    expect(evaluatePredicate(p, fields, [])).toBe(true)
    expect(evaluatePredicate({ op: 'inRange', field: 'profile.width', min: 61, max: 70 }, fields, [])).toBe(false)
  })

  it('treats unknown and prototype fields as false instead of throwing', () => {
    expect(evaluatePredicate({ op: 'equals', field: 'missing', value: null }, fields, [])).toBe(false)
    expect(evaluatePredicate({ op: 'notEquals', field: 'constructor', value: 1 }, fields, [])).toBe(false)
    expect(evaluatePredicate({ op: 'inRange', field: 'mode', min: 0, max: 1 }, fields, [])).toBe(false)
  })

  it('counts recorded learner actions, optionally per target', () => {
    const actions = [
      { type: 'select_tool', target: 'cad.toolbar.sketch' },
      { type: 'select_tool', target: 'cad.toolbar.rectangle' },
    ]
    expect(evaluatePredicate({ op: 'actionPerformed', action: 'select_tool', minCount: 2 }, {}, actions)).toBe(true)
    expect(
      evaluatePredicate({ op: 'actionPerformed', action: 'select_tool', target: 'cad.toolbar.extrude' }, {}, actions),
    ).toBe(false)
  })

  it('refuses to evaluate predicates nested beyond the depth limit', () => {
    let p: Predicate = { op: 'equals', field: 'mode', value: 'sketch' }
    for (let i = 0; i < 6; i++) p = { op: 'not', condition: { op: 'not', condition: p } }
    expect(evaluatePredicate(p, fields, [])).toBe(false)
  })
})

describe('PredicateSchema', () => {
  it('rejects expression strings and unknown operators', () => {
    expect(PredicateSchema.safeParse('state.mode === "sketch"').success).toBe(false)
    expect(PredicateSchema.safeParse({ op: 'eval', code: 'process.exit()' }).success).toBe(false)
    expect(PredicateSchema.safeParse({ op: 'equals', field: '__proto__.polluted', value: 1 }).success).toBe(false)
    expect(PredicateSchema.safeParse({ op: 'equals', field: 'mode', value: 'x', extra: 1 }).success).toBe(false)
    expect(PredicateSchema.safeParse({ op: 'inRange', field: 'a', min: 5, max: 1 }).success).toBe(false)
  })
})

describe('hero lesson content', () => {
  it('passes schema validation and CAD capability checks', () => {
    const result = parseAndCheckLesson(heroLesson)
    expect(result.ok ? [] : result.issues).toEqual([])
  })
})

describe('validateLessonCompatibility', () => {
  const base = LessonSchema.parse(heroLesson)

  it('flags unknown targets, unsupported ghost actions, fields, values and actions', () => {
    const lesson: Lesson = clone(base)
    lesson.steps[0].target = 'cad.toolbar.fillet'
    lesson.steps[0].ghostAction = { type: 'drag', target: 'cad.toolbar.sketch' }
    lesson.steps[1].completion = {
      op: 'all',
      conditions: [
        { op: 'equals', field: 'secret.field', value: 1 },
        { op: 'equals', field: 'mode', value: 'assembly' },
        { op: 'inRange', field: 'mode', min: 0, max: 1 },
        { op: 'actionPerformed', action: 'run_shell' },
      ],
    }
    const messages = validateLessonCompatibility(lesson, CAD_CAPABILITIES).map((i) => i.message)
    expect(messages).toEqual(
      expect.arrayContaining([
        'Unknown target "cad.toolbar.fillet"',
        'Target "cad.toolbar.sketch" does not support "drag" demonstrations',
        'Unknown field "secret.field"',
        'Value "assembly" is not valid for field "mode"',
        'inRange used on non-numeric field "mode"',
        'Unsupported action "run_shell"',
      ]),
    )
  })

  it('rejects lessons for simulators that are not implemented', () => {
    const lesson = { ...clone(base), tool: 'github-sim' }
    const result = parseAndCheckLesson(lesson)
    expect(result.ok).toBe(false)
  })

  it('rejects malformed lesson JSON with readable issues', () => {
    const lesson = clone(base) as unknown as { steps: Array<Record<string, unknown>> }
    lesson.steps[0].completion = 'state.mode == "sketch"'
    const result = parseAndCheckLesson(lesson)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.issues[0].path).toContain('steps.0.completion')
  })
})
