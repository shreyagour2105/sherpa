import type { FieldMap, OctaveAction, OctaveState, OctaveValue } from '@sherpa/shared'
import { evaluateOctaveCommand, evaluateOctaveScript } from './octaveInterpreter'

export function createInitialOctaveState(): OctaveState {
  return {
    version: 1,
    variables: {},
    history: [],
    lastResult: null,
    lastError: '',
    indexedCount: 0,
    solvedLinearCount: 0,
    mathFuncCount: 0,
    plot: null,
    plotCount: 0,
    lastAction: null,
    revision: 0,
  }
}

export function applyOctaveAction(state: OctaveState, action: OctaveAction): OctaveState {
  switch (action.type) {
    case 'eval_command': {
      const command = action.command.trim()
      if (!command) {
        return {
          ...state,
          lastError: 'Empty command',
          lastAction: { type: action.type, target: action.target },
          revision: state.revision + 1,
        }
      }
      const res = evaluateOctaveCommand(command, state.variables, state.plot)
      return {
        ...state,
        variables: res.variables,
        history: [
          ...state.history,
          {
            command,
            output: res.ok ? res.output : `error: ${res.error}`,
            ok: res.ok,
          },
        ],
        lastResult: res.ok ? res.lastResult : state.lastResult,
        lastError: res.ok ? '' : res.error,
        indexedCount: state.indexedCount + res.indexedDelta,
        solvedLinearCount: state.solvedLinearCount + res.solvedLinearDelta,
        mathFuncCount: state.mathFuncCount + res.mathFuncDelta,
        plot: res.plot,
        plotCount: state.plotCount + res.plotDelta,
        lastAction: { type: action.type, target: action.target },
        revision: state.revision + 1,
      }
    }

    case 'run_script': {
      const script = action.script
      if (!script.trim()) {
        return {
          ...state,
          lastError: 'Empty script',
          lastAction: { type: action.type, target: action.target },
          revision: state.revision + 1,
        }
      }
      const res = evaluateOctaveScript(script, state.variables, state.plot)
      return {
        ...state,
        variables: res.variables,
        history: [
          ...state.history,
          {
            command: '[script]',
            output: res.ok ? res.output : `error: ${res.error}`,
            ok: res.ok,
          },
        ],
        lastResult: res.ok ? (res.lastResult ?? state.lastResult) : state.lastResult,
        lastError: res.ok ? '' : res.error,
        indexedCount: state.indexedCount + res.indexedDelta,
        solvedLinearCount: state.solvedLinearCount + res.solvedLinearDelta,
        mathFuncCount: state.mathFuncCount + res.mathFuncDelta,
        plot: res.plot,
        plotCount: state.plotCount + res.plotDelta,
        lastAction: { type: action.type, target: action.target },
        revision: state.revision + 1,
      }
    }

    default:
      return state
  }
}

function classifyValue(val: OctaveValue | null): 'none' | 'scalar' | 'vector' | 'matrix' {
  if (!val) return 'none'
  if (val.kind === 'scalar') return 'scalar'
  if (val.rows === 1 && val.cols === 1) return 'scalar'
  if (val.rows === 1 || val.cols === 1) return 'vector'
  return 'matrix'
}

export function octaveFields(state: OctaveState): FieldMap {
  const vars = Object.values(state.variables)
  const hasVector = vars.some(
    (v) => v.kind === 'matrix' && ((v.rows === 1 && v.cols > 1) || (v.cols === 1 && v.rows > 1)),
  )
  const hasMatrix = vars.some((v) => v.kind === 'matrix' && v.rows > 1 && v.cols > 1)

  let lastResultScalar = 0
  if (state.lastResult?.kind === 'scalar' && Number.isFinite(state.lastResult.value)) {
    lastResultScalar = state.lastResult.value
  } else if (
    state.lastResult?.kind === 'matrix' &&
    state.lastResult.rows === 1 &&
    state.lastResult.cols === 1 &&
    Number.isFinite(state.lastResult.data[0][0])
  ) {
    lastResultScalar = state.lastResult.data[0][0]
  }

  const matrixRows =
    state.lastResult?.kind === 'matrix' ? state.lastResult.rows : state.lastResult?.kind === 'scalar' ? 1 : 0
  const matrixCols =
    state.lastResult?.kind === 'matrix' ? state.lastResult.cols : state.lastResult?.kind === 'scalar' ? 1 : 0

  const plotHasLabels = Boolean(
    state.plot && state.plot.xlabel.trim().length > 0 && state.plot.ylabel.trim().length > 0,
  )

  return {
    'octave.commandCount': state.history.length,
    'octave.lastResultType': classifyValue(state.lastResult),
    'octave.lastResultScalar': lastResultScalar,
    'octave.variableCount': Object.keys(state.variables).length,
    'octave.hasVector': hasVector,
    'octave.hasMatrix': hasMatrix,
    'octave.matrixRows': matrixRows,
    'octave.matrixCols': matrixCols,
    'octave.indexedCount': state.indexedCount,
    'octave.solvedLinearCount': state.solvedLinearCount,
    'octave.mathFuncCount': state.mathFuncCount,
    'octave.plotCount': state.plotCount,
    'octave.plotHasLabels': plotHasLabels,
    'octave.plotPointCount': state.plot ? state.plot.x.length : 0,
    'octave.lastError': state.lastError,
  }
}
