import { applyOp, type BinOp } from './boolean'

/**
 * Gate-slot circuits for the design lab and the full-adder project. The wiring is fixed; the
 * learner chooses which gate goes in each slot. Graded by comparing every row of the truth table.
 */

export const GATE_CHOICES: readonly BinOp[] = ['AND', 'OR', 'XOR', 'NAND', 'NOR']

export interface Slot {
  id: string
  label: string
  /** Signal names: circuit inputs or earlier slot ids. */
  inputs: [string, string]
}

export interface CircuitSpec {
  id: string
  title: string
  inputs: string[]
  slots: Slot[]
  /** Outputs: slot id each one reads, with a display name. */
  outputs: { name: string; from: string }[]
  /** Expected outputs per row in binary counting order of the inputs. */
  expected: Record<string, (0 | 1)[]>
  goal: string
  hints: [string, string, string]
}

export type Choice = Partial<Record<string, BinOp>>

export function rowInputs(inputs: string[], m: number): Record<string, 0 | 1> {
  const env: Record<string, 0 | 1> = {}
  inputs.forEach((name, i) => (env[name] = ((m >> (inputs.length - 1 - i)) & 1) as 0 | 1))
  return env
}

/** Evaluates the learner's circuit. Returns null for a row if any slot on its path is still empty. */
export function simulate(spec: CircuitSpec, choice: Choice): Record<string, (0 | 1 | null)[]> {
  const out: Record<string, (0 | 1 | null)[]> = Object.fromEntries(spec.outputs.map((o) => [o.name, []]))
  for (let m = 0; m < 1 << spec.inputs.length; m++) {
    const sig: Record<string, 0 | 1 | null> = rowInputs(spec.inputs, m)
    for (const s of spec.slots) {
      const op = choice[s.id]
      const [a, b] = s.inputs.map((n) => sig[n] ?? null)
      sig[s.id] = op && a !== null && b !== null && a !== undefined && b !== undefined ? applyOp(op, a, b) : null
    }
    for (const o of spec.outputs) out[o.name]!.push(sig[o.from] ?? null)
  }
  return out
}

export interface CircuitCheck {
  complete: boolean
  correct: boolean
  wrongRows: number[]
}

export function checkCircuit(spec: CircuitSpec, choice: Choice): CircuitCheck {
  const complete = spec.slots.every((s) => choice[s.id])
  const sim = simulate(spec, choice)
  const wrong = new Set<number>()
  for (const o of spec.outputs) {
    sim[o.name]!.forEach((v, i) => {
      if (v !== spec.expected[o.name]![i]) wrong.add(i)
    })
  }
  return { complete, correct: complete && wrong.size === 0, wrongRows: [...wrong].sort((a, b) => a - b) }
}

const T = (f: (e: Record<string, 0 | 1>) => 0 | 1, inputs: string[]) => Array.from({ length: 1 << inputs.length }, (_, m) => f(rowInputs(inputs, m)))

const ABC = ['A', 'B', 'C']
const twoLevel = (id: string, title: string, goal: string, f: (e: Record<string, 0 | 1>) => 0 | 1, hints: [string, string, string]): CircuitSpec => ({
  id,
  title,
  inputs: ABC,
  slots: [
    { id: 'g1', label: 'Gate 1', inputs: ['A', 'B'] },
    { id: 'g2', label: 'Gate 2', inputs: ['g1', 'C'] },
  ],
  outputs: [{ name: 'Y', from: 'g2' }],
  expected: { Y: T(f, ABC) },
  goal,
  hints,
})

/** Challenge lab: four target tables, increasing in difficulty. */
export const DESIGN_TARGETS: CircuitSpec[] = [
  twoLevel('either-and-c', 'Alarm: armed and any door open', 'Y is 1 when C is 1 and at least one of A or B is 1.', (e) => ((e.A! | e.B!) & e.C!) as 0 | 1, [
    'Read the goal as two parts: “at least one of A or B”, then “and C”.',
    'Gate 1 combines A and B; gate 2 combines that result with C.',
    'Gate 1 is OR. Gate 2 is AND.',
  ]),
  twoLevel('both-or-c', 'Override switch', 'Y is 1 when both A and B are 1, or whenever C is 1.', (e) => ((e.A! & e.B!) | e.C!) as 0 | 1, [
    'Which rows must be 1 even when A and B are 0?',
    '“Both A and B” is one gate; “or C” joins it to C.',
    'Gate 1 is AND. Gate 2 is OR.',
  ]),
  twoLevel('differ-and-c', 'Mismatch detector', 'Y is 1 only when C is 1 and A and B are different.', (e) => ((e.A! ^ e.B!) & e.C!) as 0 | 1, [
    'Which gate outputs 1 exactly when its two inputs differ?',
    'Gate 1 compares A and B. C then acts as an enable.',
    'Gate 1 is XOR. Gate 2 is AND.',
  ]),
  twoLevel('not-any-or-c', 'Idle light', 'Y is 0 only when C is 0 and at least one of A or B is 1.', (e) => (1 - ((e.A! | e.B!) & (1 - e.C!))) as 0 | 1, [
    'List the rows where Y is 0. What do A and B have in common there?',
    'Gate 1 should output 1 when neither A nor B is 1. Then Y is 1 if gate 1 is 1 or C is 1.',
    'Gate 1 is NOR. Gate 2 is OR.',
  ]),
]

const FULL_ADDER_INPUTS = ['A', 'B', 'Cin']
/** Final project: the standard full adder from two XORs, two ANDs and an OR. */
export const FULL_ADDER: CircuitSpec = {
  id: 'full-adder',
  title: 'Full adder',
  inputs: FULL_ADDER_INPUTS,
  slots: [
    { id: 'x1', label: 'Half-sum', inputs: ['A', 'B'] },
    { id: 's', label: 'Sum', inputs: ['x1', 'Cin'] },
    { id: 'a1', label: 'Carry from A, B', inputs: ['A', 'B'] },
    { id: 'a2', label: 'Carry from Cin', inputs: ['x1', 'Cin'] },
    { id: 'cout', label: 'Carry out', inputs: ['a1', 'a2'] },
  ],
  outputs: [
    { name: 'Sum', from: 's' },
    { name: 'Cout', from: 'cout' },
  ],
  expected: {
    Sum: T((e) => (e.A! ^ e.B! ^ e.Cin!) as 0 | 1, FULL_ADDER_INPUTS),
    Cout: T((e) => ((e.A! & e.B!) | (e.Cin! & (e.A! ^ e.B!))) as 0 | 1, FULL_ADDER_INPUTS),
  },
  goal: 'Add three bits: Sum is 1 when an odd number of inputs are 1; Cout is 1 when two or more are 1.',
  hints: [
    'A full adder is two half adders plus one gate that merges their carries.',
    'The half-sum and the sum both use the gate that outputs 1 when its inputs differ. Both carries come from “both inputs are 1”.',
    'Half-sum XOR, Sum XOR, both carries AND, Carry out OR.',
  ],
}

/** Adds two n-bit binary strings column by column, as a chain of full adders would. */
export function rippleAdd(a: string, b: string): { sum: string; carries: (0 | 1)[] } {
  const n = Math.max(a.length, b.length)
  const pa = a.padStart(n, '0')
  const pb = b.padStart(n, '0')
  let carry: 0 | 1 = 0
  const carries: (0 | 1)[] = []
  let sum = ''
  for (let i = n - 1; i >= 0; i--) {
    const x = (pa[i] === '1' ? 1 : 0) as 0 | 1
    const y = (pb[i] === '1' ? 1 : 0) as 0 | 1
    const s = (x ^ y ^ carry) as 0 | 1
    carry = ((x & y) | (carry & (x ^ y))) as 0 | 1
    carries.unshift(carry)
    sum = String(s) + sum
  }
  return { sum: (carry ? '1' : '') + sum, carries }
}
