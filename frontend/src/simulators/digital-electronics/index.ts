export { GATE_METADATA, evaluateGate, getRequiredInputCount, invertBit } from './gates';
export { evaluateHalfAdder, generateHalfAdderTruthTable } from './halfAdder';
export { generateTruthTable, getInputCombinations } from './truthTable';
export { validateCircuit } from './validation';
export type {
  Bit,
  CircuitConfig,
  CircuitGateNode,
  CircuitInputNode,
  CircuitOutputNode,
  CircuitValidationResult,
  CircuitWire,
  GateMetadata,
  GateType,
  HalfAdderInput,
  HalfAdderOutput,
  HalfAdderTruthTableRow,
  TruthTable,
  TruthTableRow,
  ValidationErrorCode,
  ValidationIssue,
} from './types';
