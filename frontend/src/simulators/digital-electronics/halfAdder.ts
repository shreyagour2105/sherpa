import { evaluateGate } from './gates';
import { getInputCombinations } from './truthTable';
import type {
  HalfAdderInput,
  HalfAdderOutput,
  HalfAdderTruthTableRow,
} from './types';

/**
 * Evaluates a Half-Adder circuit for two single-bit inputs (A and B):
 * - Sum = A XOR B
 * - Carry = A AND B
 */
export function evaluateHalfAdder(input: HalfAdderInput): HalfAdderOutput {
  const { a, b } = input;
  return {
    sum: evaluateGate('XOR', [a, b]),
    carry: evaluateGate('AND', [a, b]),
  };
}

/**
 * Generates all 4 rows of the Half-Adder truth table (00, 01, 10, 11).
 */
export function generateHalfAdderTruthTable(): readonly HalfAdderTruthTableRow[] {
  return getInputCombinations(2).map(([a, b]) => {
    const { sum, carry } = evaluateHalfAdder({ a, b });
    return { a, b, sum, carry };
  });
}
