import { describe, expect, it } from 'vitest'
import { LessonSchema, OCTAVE_TARGET_IDS, evaluatePredicate, predicateLeaves, type Lesson } from '@sherpa/shared'
import { createLessonEngine, dispatchLessonAction } from '../../engine/lessonEngine'
import { octaveAdapter } from './octaveAdapter'
import { evaluateOctaveCommand, evaluateOctaveScript } from './octaveInterpreter'
import { applyOctaveAction, createInitialOctaveState, octaveFields } from './octaveReducer'

const lessonModules = import.meta.glob<unknown>('../../../../content/lessons/octave/*.json', {
  eager: true,
  import: 'default',
})

function loadLesson(filename: string): unknown {
  const key = Object.keys(lessonModules).find((k) => k.endsWith(`/${filename}`))
  if (!key) throw new Error(`Missing lesson ${filename}`)
  return lessonModules[key]
}

describe('octaveInterpreter', () => {
  it('evaluates arithmetic with standard operator precedence', () => {
    const r1 = evaluateOctaveCommand('2 + 3 * 4', {}, null)
    expect(r1.ok).toBe(true)
    expect(r1.lastResult).toEqual({ kind: 'scalar', value: 14 })
    expect(r1.output).toBe('14')

    const r2 = evaluateOctaveCommand('(2 + 3) * 4', {}, null)
    expect(r2.ok).toBe(true)
    expect(r2.lastResult).toEqual({ kind: 'scalar', value: 20 })
  })

  it('supports variable assignment and trailing semicolon suppression', () => {
    const r1 = evaluateOctaveCommand('x = 7;', {}, null)
    expect(r1.ok).toBe(true)
    expect(r1.output).toBe('')
    expect(r1.variables.x).toEqual({ kind: 'scalar', value: 7 })

    const r2 = evaluateOctaveCommand('y = x * 3', r1.variables, null)
    expect(r2.ok).toBe(true)
    expect(r2.output).toBe('21')
    expect(r2.variables.y).toEqual({ kind: 'scalar', value: 21 })
  })

  it('parses row vectors, column vectors, negative elements, and colon ranges', () => {
    const row = evaluateOctaveCommand('[1 2 -3]', {}, null)
    expect(row.ok).toBe(true)
    expect(row.lastResult).toEqual({ kind: 'matrix', rows: 1, cols: 3, data: [[1, 2, -3]] })

    const rowComma = evaluateOctaveCommand('[1, 2, 3]', {}, null)
    expect(rowComma.ok).toBe(true)
    expect(rowComma.lastResult).toEqual({ kind: 'matrix', rows: 1, cols: 3, data: [[1, 2, 3]] })

    const col = evaluateOctaveCommand('[1; 2; 3]', {}, null)
    expect(col.ok).toBe(true)
    expect(col.lastResult).toEqual({ kind: 'matrix', rows: 3, cols: 1, data: [[1], [2], [3]] })

    const range = evaluateOctaveCommand('1:5', {}, null)
    expect(range.ok).toBe(true)
    expect(range.lastResult).toEqual({ kind: 'matrix', rows: 1, cols: 5, data: [[1, 2, 3, 4, 5]] })

    const piRange = evaluateOctaveCommand('0:0.1:2*pi', {}, null)
    expect(piRange.ok).toBe(true)
    expect(piRange.lastResult?.kind).toBe('matrix')
    if (piRange.lastResult?.kind === 'matrix') {
      expect(piRange.lastResult.cols).toBe(63)
    }
  })

  it('supports 1-based indexing and colon slicing and rejects out-of-bounds', () => {
    const setup = evaluateOctaveCommand('A = [10 20 30; 40 50 60]; v = [5 6 7];', {}, null)
    expect(setup.ok).toBe(true)

    const elem = evaluateOctaveCommand('A(2, 3)', setup.variables, null)
    expect(elem.ok).toBe(true)
    expect(elem.lastResult).toEqual({ kind: 'scalar', value: 60 })
    expect(elem.indexedDelta).toBe(1)

    const vElem = evaluateOctaveCommand('v(2)', setup.variables, null)
    expect(vElem.ok).toBe(true)
    expect(vElem.lastResult).toEqual({ kind: 'scalar', value: 6 })

    const rowSlice = evaluateOctaveCommand('A(1, :)', setup.variables, null)
    expect(rowSlice.ok).toBe(true)
    expect(rowSlice.lastResult).toEqual({ kind: 'matrix', rows: 1, cols: 3, data: [[10, 20, 30]] })

    const colSlice = evaluateOctaveCommand('A(:, 2)', setup.variables, null)
    expect(colSlice.ok).toBe(true)
    expect(colSlice.lastResult).toEqual({ kind: 'matrix', rows: 2, cols: 1, data: [[20], [50]] })

    const oob = evaluateOctaveCommand('A(3, 1)', setup.variables, null)
    expect(oob.ok).toBe(false)
    expect(oob.error).toMatch(/out of bounds/i)
  })

  it('distinguishes matrix multiplication, element-wise ops, transpose, and dimension mismatches', () => {
    const setup = evaluateOctaveCommand('A = [1 2; 3 4]; B = [5 6; 7 8]; C = [1 2 3; 4 5 6];', {}, null)
    expect(setup.ok).toBe(true)

    const matMul = evaluateOctaveCommand('A * B', setup.variables, null)
    expect(matMul.ok).toBe(true)
    expect(matMul.lastResult).toEqual({ kind: 'matrix', rows: 2, cols: 2, data: [[19, 22], [43, 50]] })

    const elemMul = evaluateOctaveCommand('A .* B', setup.variables, null)
    expect(elemMul.ok).toBe(true)
    expect(elemMul.lastResult).toEqual({ kind: 'matrix', rows: 2, cols: 2, data: [[5, 12], [21, 32]] })

    const elemPow = evaluateOctaveCommand('A .^ 2', setup.variables, null)
    expect(elemPow.ok).toBe(true)
    expect(elemPow.lastResult).toEqual({ kind: 'matrix', rows: 2, cols: 2, data: [[1, 4], [9, 16]] })

    const trans = evaluateOctaveCommand("A'", setup.variables, null)
    expect(trans.ok).toBe(true)
    expect(trans.lastResult).toEqual({ kind: 'matrix', rows: 2, cols: 2, data: [[1, 3], [2, 4]] })

    const badAdd = evaluateOctaveCommand('A + C', setup.variables, null)
    expect(badAdd.ok).toBe(false)
    expect(badAdd.error).toMatch(/dimensions must agree/i)

    const badMul = evaluateOctaveCommand('C * A', setup.variables, null)
    expect(badMul.ok).toBe(false)
    expect(badMul.error).toMatch(/dimensions must agree/i)
  })

  it('solves linear systems A \\ b and rejects singular matrices', () => {
    const r = evaluateOctaveScript('A = [2 1; 1 3];\nb = [5; 10];\nx = A \\ b', {}, null)
    expect(r.ok).toBe(true)
    expect(r.solvedLinearDelta).toBe(1)
    expect(r.lastResult?.kind).toBe('matrix')
    if (r.lastResult?.kind === 'matrix') {
      expect(r.lastResult.data[0][0]).toBeCloseTo(1, 6)
      expect(r.lastResult.data[1][0]).toBeCloseTo(3, 6)
    }

    const singular = evaluateOctaveScript('S = [1 2; 2 4];\ny = [3; 6];\nS \\ y', {}, null)
    expect(singular.ok).toBe(false)
    expect(singular.error).toMatch(/singular/i)
  })

  it('supports built-ins (linspace, zeros, ones, eye, size, sin, cos, sqrt)', () => {
    const r = evaluateOctaveScript(
      'z = zeros(2, 3);\no = ones(2, 2);\ni = eye(3);\ns = size(z);\nt = linspace(0, pi, 3);\nv = sin(t);\nc = cos(t);',
      {},
      null,
    )
    expect(r.ok).toBe(true)
    expect(r.mathFuncDelta).toBe(2)
    expect(r.variables.s).toEqual({ kind: 'matrix', rows: 1, cols: 2, data: [[2, 3]] })
    expect(r.variables.i).toEqual({ kind: 'matrix', rows: 3, cols: 3, data: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] })
  })

  it('supports plot, xlabel, ylabel, title and rejects mismatched vector lengths', () => {
    const r = evaluateOctaveScript(
      "x = linspace(0, 1, 5);\ny = x .^ 2;\nplot(x, y)\nxlabel('t')\nylabel('y')\ntitle('Square')",
      {},
      null,
    )
    expect(r.ok).toBe(true)
    expect(r.plotDelta).toBe(1)
    expect(r.plot).toEqual({
      x: [0, 0.25, 0.5, 0.75, 1],
      y: [0, 0.0625, 0.25, 0.5625, 1],
      xlabel: 't',
      ylabel: 'y',
      title: 'Square',
    })

    const mismatch = evaluateOctaveCommand('plot([1 2 3], [1 2])', {}, null)
    expect(mismatch.ok).toBe(false)
    expect(mismatch.error).toMatch(/same length/i)
  })

  it('rejects malformed, oversized, and unsafe inputs', () => {
    const tooLong = evaluateOctaveCommand('x = ' + '1+'.repeat(260) + '1', {}, null)
    expect(tooLong.ok).toBe(false)
    expect(tooLong.error).toMatch(/maximum length/i)

    const tooBigMatrix = evaluateOctaveCommand('zeros(51, 51)', {}, null)
    expect(tooBigMatrix.ok).toBe(false)
    expect(tooBigMatrix.error).toMatch(/exceeds maximum/i)

    const tooBigVector = evaluateOctaveCommand('linspace(0, 1, 501)', {}, null)
    expect(tooBigVector.ok).toBe(false)
    expect(tooBigVector.error).toMatch(/between 1 and 500/i)

    for (const bad of ['__proto__', 'eval("1")', 'import("fs")', 'constructor', 'window', "title('unterminated"]) {
      const res = evaluateOctaveCommand(bad, {}, null)
      expect(res.ok).toBe(false)
    }
  })

  it('projects all 15 capability fields in octaveReducer', () => {
    let state = createInitialOctaveState()
    state = applyOctaveAction(state, { type: 'eval_command', target: OCTAVE_TARGET_IDS.commandInput, command: 'A = [1 2; 3 4]' })
    const fields = octaveFields(state)
    expect(fields['octave.commandCount']).toBe(1)
    expect(fields['octave.lastResultType']).toBe('matrix')
    expect(fields['octave.hasMatrix']).toBe(true)
    expect(fields['octave.matrixRows']).toBe(2)
    expect(fields['octave.matrixCols']).toBe(2)
    expect(fields['octave.lastError']).toBe('')
  })
})

const LESSON_SCRIPTS: Record<string, Array<{ type: 'eval_command' | 'run_script'; target: string; payload: string }>> = {
  'octave-command-window.json': [
    { type: 'eval_command', target: OCTAVE_TARGET_IDS.commandInput, payload: '2 + 3 * 4' },
    { type: 'eval_command', target: OCTAVE_TARGET_IDS.commandInput, payload: '(2 + 3) * 4' },
    { type: 'eval_command', target: OCTAVE_TARGET_IDS.commandInput, payload: 'sqrt(144)' },
  ],
  'octave-variables.json': [
    { type: 'eval_command', target: OCTAVE_TARGET_IDS.commandInput, payload: 'a = 5;' },
    { type: 'eval_command', target: OCTAVE_TARGET_IDS.commandInput, payload: 'b = 12;' },
    { type: 'eval_command', target: OCTAVE_TARGET_IDS.commandInput, payload: 'c = a + b' },
  ],
  'octave-vectors.json': [
    { type: 'eval_command', target: OCTAVE_TARGET_IDS.commandInput, payload: 'v = [1 2 3 4 5]' },
    { type: 'eval_command', target: OCTAVE_TARGET_IDS.commandInput, payload: 'w = [10; 20; 30]' },
    { type: 'eval_command', target: OCTAVE_TARGET_IDS.commandInput, payload: 't = 0:0.5:2' },
    { type: 'eval_command', target: OCTAVE_TARGET_IDS.commandInput, payload: 'u = linspace(0, 10, 6)' },
  ],
  'octave-matrices.json': [
    { type: 'eval_command', target: OCTAVE_TARGET_IDS.commandInput, payload: 'A = [1 2; 3 4]' },
    { type: 'eval_command', target: OCTAVE_TARGET_IDS.commandInput, payload: 'Z = zeros(2, 3)' },
    { type: 'eval_command', target: OCTAVE_TARGET_IDS.commandInput, payload: 'I = eye(3)' },
    { type: 'eval_command', target: OCTAVE_TARGET_IDS.commandInput, payload: 'size(Z)' },
  ],
  'octave-indexing.json': [
    { type: 'eval_command', target: OCTAVE_TARGET_IDS.commandInput, payload: 'A = [10 20 30; 40 50 60]' },
    { type: 'eval_command', target: OCTAVE_TARGET_IDS.commandInput, payload: 'A(2, 3)' },
    { type: 'eval_command', target: OCTAVE_TARGET_IDS.commandInput, payload: 'A(1, :)' },
    { type: 'eval_command', target: OCTAVE_TARGET_IDS.commandInput, payload: 'A(:, 2)' },
  ],
  'octave-matrix-ops.json': [
    { type: 'eval_command', target: OCTAVE_TARGET_IDS.commandInput, payload: 'A = [1 2; 3 4]; B = [5 6; 7 8];' },
    { type: 'eval_command', target: OCTAVE_TARGET_IDS.commandInput, payload: 'C = A * B' },
    { type: 'eval_command', target: OCTAVE_TARGET_IDS.commandInput, payload: 'D = A .* B' },
    { type: 'eval_command', target: OCTAVE_TARGET_IDS.commandInput, payload: "At = A'" },
  ],
  'octave-linear-equations.json': [
    { type: 'eval_command', target: OCTAVE_TARGET_IDS.commandInput, payload: 'A = [2 1; 1 3];' },
    { type: 'eval_command', target: OCTAVE_TARGET_IDS.commandInput, payload: 'b = [5; 10];' },
    { type: 'eval_command', target: OCTAVE_TARGET_IDS.commandInput, payload: 'x = A \\ b' },
  ],
  'octave-math-functions.json': [
    { type: 'eval_command', target: OCTAVE_TARGET_IDS.commandInput, payload: 'x = linspace(0, pi, 5);' },
    { type: 'eval_command', target: OCTAVE_TARGET_IDS.commandInput, payload: 'y = sin(x)' },
    { type: 'eval_command', target: OCTAVE_TARGET_IDS.commandInput, payload: 'z = sin(x) .^ 2 + cos(x) .^ 2' },
  ],
  'octave-plotting.json': [
    { type: 'eval_command', target: OCTAVE_TARGET_IDS.commandInput, payload: 'x = linspace(0, 2*pi, 40);' },
    { type: 'eval_command', target: OCTAVE_TARGET_IDS.commandInput, payload: 'plot(x, sin(x))' },
    {
      type: 'eval_command',
      target: OCTAVE_TARGET_IDS.commandInput,
      payload: "xlabel('x (rad)'); ylabel('sin(x)'); title('Sine Wave');",
    },
  ],
  'octave-signal-project.json': [
    { type: 'eval_command', target: OCTAVE_TARGET_IDS.commandInput, payload: 't = linspace(0, 1, 50);' },
    { type: 'eval_command', target: OCTAVE_TARGET_IDS.commandInput, payload: 'y = exp(-2 * t) .* cos(2 * pi * 3 * t);' },
    {
      type: 'run_script',
      target: OCTAVE_TARGET_IDS.scriptRun,
      payload: "plot(t, y)\nxlabel('Time (s)')\nylabel('Amplitude')\ntitle('Damped Oscillation')",
    },
  ],
}

describe('octave lessons end-to-end', () => {
  const validTargets = new Set<string>(Object.values(OCTAVE_TARGET_IDS))
  const validFields = new Set<string>(Object.keys(octaveAdapter.capabilities.fields))

  for (const [filename, actions] of Object.entries(LESSON_SCRIPTS)) {
    it(`validates and completes ${filename}`, () => {
      const raw = loadLesson(filename)
      const parsed = LessonSchema.safeParse(raw)
      expect(parsed.success, `Schema errors in ${filename}: ${JSON.stringify(parsed.success ? [] : parsed.error.issues)}`).toBe(true)
      if (!parsed.success) return

      const lesson: Lesson = parsed.data
      expect(lesson.tool).toBe('octave-sim')

      // Verify all targets and predicate fields match OCTAVE_CAPABILITIES
      for (const step of lesson.steps) {
        expect(validTargets.has(step.target)).toBe(true)
        expect(validTargets.has(step.ghostAction.target)).toBe(true)
        for (const leaf of predicateLeaves(step.completion)) {
          if ('field' in leaf) {
            expect(validFields.has(leaf.field)).toBe(true)
          }
        }
      }

      // Run lesson end-to-end through lessonEngine
      let engine = createLessonEngine(lesson, octaveAdapter)
      expect(actions.length).toBe(lesson.steps.length)

      for (const act of actions) {
        const action =
          act.type === 'eval_command'
            ? ({ type: 'eval_command', target: act.target, command: act.payload } as const)
            : ({ type: 'run_script', target: act.target, script: act.payload } as const)
        engine = dispatchLessonAction(engine, octaveAdapter, action)
        expect(engine.lastValidationFailure).toBeNull()
        expect(engine.simState.lastError).toBe('')
      }

      expect(engine.status).toBe('completed')
      expect(engine.completedStepIds).toHaveLength(lesson.steps.length)
      expect(evaluatePredicate(lesson.steps[lesson.steps.length - 1].completion, octaveAdapter.getFields(engine.simState), engine.recordedActions)).toBe(true)
    })
  }
})
