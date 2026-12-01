import {
  DE_TARGET_IDS,
  DIGITAL_ELECTRONICS_CAPABILITIES,
  type DeAction,
  type DeMode,
  type FieldMap,
} from '@sherpa/shared'
import type { ActionResult, SimulatorAdapter } from '../../engine/simulatorAdapter'
import {
  evaluateGate,
  evaluateHalfAdder,
  generateHalfAdderTruthTable,
  generateTruthTable,
  getRequiredInputCount,
  validateCircuit,
  type Bit,
  type CircuitConfig,
  type GateType,
  type HalfAdderTruthTableRow,
  type TruthTable,
} from './index'

export interface DeState {
  version: 1
  mode: DeMode
  gateType: GateType
  inputA: Bit
  inputB: Bit
  testedCombinations: string[]
  truthTable: TruthTable | null
  halfAdderTruthTable: readonly HalfAdderTruthTableRow[] | null
  revision: number
  lastAction: ActionResult | null
}

function comboKey(mode: DeMode, gateType: GateType, inputA: Bit, inputB: Bit): string {
  if (mode === 'single-gate' && getRequiredInputCount(gateType) === 1) {
    return `${inputA}`
  }
  return `${inputA}${inputB}`
}

export function buildActiveCircuitConfig(state: DeState): CircuitConfig {
  if (state.mode === 'half-adder') {
    return {
      inputs: [
        { id: 'in-a', label: 'A', value: state.inputA },
        { id: 'in-b', label: 'B', value: state.inputB },
      ],
      gates: [
        { id: 'gate-xor', type: 'XOR', label: 'Sum XOR' },
        { id: 'gate-and', type: 'AND', label: 'Carry AND' },
      ],
      outputs: [
        { id: 'out-sum', label: 'Sum' },
        { id: 'out-carry', label: 'Carry' },
      ],
      wires: [
        { id: 'w-a-xor', fromNodeId: 'in-a', toNodeId: 'gate-xor', toPinIndex: 0 },
        { id: 'w-b-xor', fromNodeId: 'in-b', toNodeId: 'gate-xor', toPinIndex: 1 },
        { id: 'w-a-and', fromNodeId: 'in-a', toNodeId: 'gate-and', toPinIndex: 0 },
        { id: 'w-b-and', fromNodeId: 'in-b', toNodeId: 'gate-and', toPinIndex: 1 },
        { id: 'w-xor-sum', fromNodeId: 'gate-xor', toNodeId: 'out-sum', toPinIndex: 0 },
        { id: 'w-and-carry', fromNodeId: 'gate-and', toNodeId: 'out-carry', toPinIndex: 0 },
      ],
    }
  }

  const inputCount = getRequiredInputCount(state.gateType)
  const inputs =
    inputCount === 1
      ? [{ id: 'in-a', label: 'A', value: state.inputA }]
      : [
          { id: 'in-a', label: 'A', value: state.inputA },
          { id: 'in-b', label: 'B', value: state.inputB },
        ]
  const wires =
    inputCount === 1
      ? [
          { id: 'w-a', fromNodeId: 'in-a', toNodeId: 'gate-main', toPinIndex: 0 },
          { id: 'w-out', fromNodeId: 'gate-main', toNodeId: 'out-main', toPinIndex: 0 },
        ]
      : [
          { id: 'w-a', fromNodeId: 'in-a', toNodeId: 'gate-main', toPinIndex: 0 },
          { id: 'w-b', fromNodeId: 'in-b', toNodeId: 'gate-main', toPinIndex: 1 },
          { id: 'w-out', fromNodeId: 'gate-main', toNodeId: 'out-main', toPinIndex: 0 },
        ]

  return {
    inputs,
    gates: [{ id: 'gate-main', type: state.gateType, label: `${state.gateType} Gate` }],
    outputs: [{ id: 'out-main', label: 'Output' }],
    wires,
  }
}

export function createInitialDeState(): DeState {
  return {
    version: 1,
    mode: 'single-gate',
    gateType: 'AND',
    inputA: 0,
    inputB: 0,
    testedCombinations: ['00'],
    truthTable: null,
    halfAdderTruthTable: null,
    revision: 0,
    lastAction: null,
  }
}

export function applyDeAction(state: DeState, action: DeAction): DeState {
  const revision = state.revision + 1

  switch (action.type) {
    case 'reset_circuit': {
      return {
        ...createInitialDeState(),
        revision,
        lastAction: { type: action.type, target: action.target, ok: true, message: 'Circuit reset.' },
      }
    }

    case 'select_mode': {
      const initialKey = comboKey(action.mode, state.gateType, state.inputA, state.inputB)
      return {
        ...state,
        mode: action.mode,
        testedCombinations: [initialKey],
        truthTable: null,
        halfAdderTruthTable: null,
        revision,
        lastAction: {
          type: action.type,
          target: action.target,
          ok: true,
          message: action.mode === 'half-adder' ? 'Switched to Half-Adder circuit.' : 'Switched to Single Gate mode.',
        },
      }
    }

    case 'select_gate': {
      const initialKey = comboKey('single-gate', action.gate, state.inputA, state.inputB)
      return {
        ...state,
        mode: 'single-gate',
        gateType: action.gate,
        testedCombinations: [initialKey],
        truthTable: null,
        halfAdderTruthTable: null,
        revision,
        lastAction: {
          type: action.type,
          target: action.target,
          ok: true,
          message: `Selected ${action.gate} gate.`,
        },
      }
    }

    case 'toggle_input': {
      if (action.input === 'b' && state.mode === 'single-gate' && getRequiredInputCount(state.gateType) === 1) {
        return {
          ...state,
          revision,
          lastAction: {
            type: action.type,
            target: action.target,
            ok: false,
            message: `${state.gateType} gate only uses Input A.`,
          },
        }
      }

      const nextA: Bit = action.input === 'a' ? (state.inputA === 1 ? 0 : 1) : state.inputA
      const nextB: Bit = action.input === 'b' ? (state.inputB === 1 ? 0 : 1) : state.inputB
      const key = comboKey(state.mode, state.gateType, nextA, nextB)
      const testedCombinations = state.testedCombinations.includes(key)
        ? state.testedCombinations
        : [...state.testedCombinations, key]

      return {
        ...state,
        inputA: nextA,
        inputB: nextB,
        testedCombinations,
        revision,
        lastAction: {
          type: action.type,
          target: action.target,
          ok: true,
          message: `Set ${action.input.toUpperCase()} = ${action.input === 'a' ? nextA : nextB}.`,
        },
      }
    }

    case 'generate_truth_table': {
      if (state.mode === 'half-adder') {
        return {
          ...state,
          halfAdderTruthTable: generateHalfAdderTruthTable(),
          truthTable: null,
          revision,
          lastAction: {
            type: action.type,
            target: action.target,
            ok: true,
            message: 'Generated Half-Adder truth table.',
          },
        }
      }

      return {
        ...state,
        truthTable: generateTruthTable(state.gateType),
        halfAdderTruthTable: null,
        revision,
        lastAction: {
          type: action.type,
          target: action.target,
          ok: true,
          message: `Generated ${state.gateType} truth table.`,
        },
      }
    }
  }
}

export function deFields(state: DeState): FieldMap {
  const validation = validateCircuit(buildActiveCircuitConfig(state))
  const singleOutput: Bit | null =
    state.mode === 'single-gate'
      ? evaluateGate(
          state.gateType,
          getRequiredInputCount(state.gateType) === 1 ? [state.inputA] : [state.inputA, state.inputB],
        )
      : null
  const halfAdder = state.mode === 'half-adder' ? evaluateHalfAdder({ a: state.inputA, b: state.inputB }) : null

  return {
    mode: state.mode,
    'gate.type': state.gateType,
    'gate.testedCount': state.testedCombinations.length,
    'input.a': state.inputA,
    'input.b': state.inputB,
    'output.value': singleOutput,
    'output.sum': halfAdder ? halfAdder.sum : null,
    'output.carry': halfAdder ? halfAdder.carry : null,
    'circuit.valid': validation.isValid,
    'truthTable.generated': state.mode === 'half-adder' ? state.halfAdderTruthTable !== null : state.truthTable !== null,
  }
}

export const deAdapter: SimulatorAdapter<DeState, DeAction> = {
  id: 'digital-electronics-sim',
  capabilities: DIGITAL_ELECTRONICS_CAPABILITIES,
  createInitialState: createInitialDeState,
  applyAction: applyDeAction,
  getFields: deFields,
  getLastAction: (state) => state.lastAction,
}

export { DE_TARGET_IDS }
