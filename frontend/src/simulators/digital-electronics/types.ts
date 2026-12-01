/**
 * Digital signal level:
 * - 0 = OFF / Low
 * - 1 = ON / High
 */
export type Bit = 0 | 1;

/**
 * Supported logic gate types (using a string union instead of an enum
 * so TypeScript stays compatible with `erasableSyntaxOnly`).
 */
export type GateType =
  | 'AND'
  | 'OR'
  | 'NOT'
  | 'NAND'
  | 'NOR'
  | 'XOR'
  | 'XNOR';

/**
 * Metadata describing a single logic gate's input requirements.
 */
export interface GateMetadata {
  type: GateType;
  label: string;
  inputCount: 1 | 2;
}

/**
 * A single row inside a gate's truth table.
 */
export interface TruthTableRow {
  inputs: readonly Bit[];
  output: Bit;
}

/**
 * Complete truth table for a logic gate.
 */
export interface TruthTable {
  gateType: GateType;
  inputLabels: readonly string[];
  outputLabel: string;
  rows: readonly TruthTableRow[];
}

/**
 * Inputs passed into a Half-Adder circuit.
 */
export interface HalfAdderInput {
  a: Bit;
  b: Bit;
}

/**
 * Outputs produced by a Half-Adder circuit.
 */
export interface HalfAdderOutput {
  sum: Bit;
  carry: Bit;
}

/**
 * A single row in the Half-Adder truth table.
 */
export interface HalfAdderTruthTableRow {
  a: Bit;
  b: Bit;
  sum: Bit;
  carry: Bit;
}

/**
 * An input switch node in a circuit configuration.
 */
export interface CircuitInputNode {
  id: string;
  label: string;
  value: Bit;
}

/**
 * A logic gate node in a circuit configuration.
 */
export interface CircuitGateNode {
  id: string;
  type: GateType;
  label?: string;
}

/**
 * An output indicator (LED / probe) in a circuit configuration.
 */
export interface CircuitOutputNode {
  id: string;
  label: string;
}

/**
 * A wire connecting the output of one node to an input pin of another node.
 */
export interface CircuitWire {
  id: string;
  /** ID of the source input switch or logic gate. */
  fromNodeId: string;
  /** ID of the destination logic gate or output indicator. */
  toNodeId: string;
  /** Zero-based input pin index on the destination node (0 for NOT/output, 0 or 1 for 2-input gates). */
  toPinIndex: number;
}

/**
 * Complete description of a combinational digital circuit.
 */
export interface CircuitConfig {
  inputs: readonly CircuitInputNode[];
  gates: readonly CircuitGateNode[];
  outputs: readonly CircuitOutputNode[];
  wires: readonly CircuitWire[];
}

/**
 * Machine-readable categories for circuit validation errors.
 */
export type ValidationErrorCode =
  | 'DUPLICATE_NODE_ID'
  | 'DUPLICATE_WIRE_ID'
  | 'MISSING_SOURCE_NODE'
  | 'MISSING_TARGET_NODE'
  | 'INVALID_SOURCE_NODE'
  | 'INVALID_TARGET_NODE'
  | 'SELF_CONNECTION'
  | 'INVALID_PIN_INDEX'
  | 'PIN_ALREADY_CONNECTED'
  | 'UNCONNECTED_GATE_INPUT'
  | 'UNCONNECTED_OUTPUT'
  | 'NO_OUTPUTS_DEFINED'
  | 'CYCLE_DETECTED';

/**
 * A single validation issue discovered in a circuit configuration.
 */
export interface ValidationIssue {
  code: ValidationErrorCode;
  message: string;
  nodeId?: string;
  wireId?: string;
  pinIndex?: number;
}

/**
 * Result of validating a circuit configuration.
 */
export interface CircuitValidationResult {
  isValid: boolean;
  issues: readonly ValidationIssue[];
}
