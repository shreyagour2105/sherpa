import type { Bit, GateMetadata, GateType } from './types';

/**
 * Metadata table for every supported logic gate.
 */
export const GATE_METADATA: Record<GateType, GateMetadata> = {
  AND: { type: 'AND', label: 'AND Gate', inputCount: 2 },
  OR: { type: 'OR', label: 'OR Gate', inputCount: 2 },
  NOT: { type: 'NOT', label: 'NOT Gate', inputCount: 1 },
  NAND: { type: 'NAND', label: 'NAND Gate', inputCount: 2 },
  NOR: { type: 'NOR', label: 'NOR Gate', inputCount: 2 },
  XOR: { type: 'XOR', label: 'XOR Gate', inputCount: 2 },
  XNOR: { type: 'XNOR', label: 'XNOR Gate', inputCount: 2 },
};

/**
 * Returns how many input pins a given gate requires (1 for NOT, 2 for all others).
 */
export function getRequiredInputCount(gateType: GateType): 1 | 2 {
  return GATE_METADATA[gateType].inputCount;
}

/**
 * Flips a single digital bit: 0 -> 1, 1 -> 0.
 */
export function invertBit(bit: Bit): Bit {
  return bit === 1 ? 0 : 1;
}

/**
 * Evaluates a logic gate for the supplied input bits.
 *
 * Throws an Error if the number of inputs does not match the gate's
 * required input count.
 */
export function evaluateGate(gateType: GateType, inputs: readonly Bit[]): Bit {
  const requiredCount = getRequiredInputCount(gateType);
  if (inputs.length !== requiredCount) {
    throw new Error(
      `${gateType} gate requires ${requiredCount} input(s), but received ${inputs.length}.`,
    );
  }

  if (gateType === 'NOT') {
    return invertBit(inputs[0]);
  }

  const [a, b] = inputs;

  switch (gateType) {
    case 'AND':
      return a === 1 && b === 1 ? 1 : 0;
    case 'OR':
      return a === 1 || b === 1 ? 1 : 0;
    case 'NAND':
      return a === 1 && b === 1 ? 0 : 1;
    case 'NOR':
      return a === 1 || b === 1 ? 0 : 1;
    case 'XOR':
      return a !== b ? 1 : 0;
    case 'XNOR':
      return a === b ? 1 : 0;
  }
}
