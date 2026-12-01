import { evaluateGate, getRequiredInputCount } from './gates';
import type { Bit, GateType, TruthTable, TruthTableRow } from './types';

const ONE_INPUT_COMBINATIONS: readonly (readonly Bit[])[] = [[0], [1]];

const TWO_INPUT_COMBINATIONS: readonly (readonly Bit[])[] = [
  [0, 0],
  [0, 1],
  [1, 0],
  [1, 1],
];

/**
 * Generates all possible binary input combinations in standard counting order
 * for either 1-input or 2-input gates.
 */
export function getInputCombinations(inputCount: 1 | 2): readonly (readonly Bit[])[] {
  return inputCount === 1 ? ONE_INPUT_COMBINATIONS : TWO_INPUT_COMBINATIONS;
}

/**
 * Generates the complete truth table for any supported logic gate.
 */
export function generateTruthTable(gateType: GateType): TruthTable {
  const inputCount = getRequiredInputCount(gateType);
  const inputLabels = inputCount === 1 ? ['A'] : ['A', 'B'];
  const combinations = getInputCombinations(inputCount);

  const rows: TruthTableRow[] = combinations.map((inputs) => ({
    inputs,
    output: evaluateGate(gateType, inputs),
  }));

  return {
    gateType,
    inputLabels,
    outputLabel: 'Output',
    rows,
  };
}
