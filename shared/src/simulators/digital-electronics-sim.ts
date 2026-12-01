import { z } from 'zod'
import type { SimulatorCapabilities, TargetSpec } from '../capabilities'

/**
 * Contract for the Sherpa Digital Electronics practice simulator ("digital-electronics-sim").
 */

export const DE_MODES = ['single-gate', 'half-adder'] as const
export const DeModeSchema = z.enum(DE_MODES)
export type DeMode = z.infer<typeof DeModeSchema>

export const DE_GATE_TYPES = ['AND', 'OR', 'NOT', 'NAND', 'NOR', 'XOR', 'XNOR'] as const
export const DeGateTypeSchema = z.enum(DE_GATE_TYPES)
export type DeGateType = z.infer<typeof DeGateTypeSchema>

export const DE_TARGET_IDS = {
  switchA: 'de.switch.a',
  switchB: 'de.switch.b',
  gateAnd: 'de.gate.and',
  gateOr: 'de.gate.or',
  gateNot: 'de.gate.not',
  gateNand: 'de.gate.nand',
  gateNor: 'de.gate.nor',
  gateXor: 'de.gate.xor',
  gateXnor: 'de.gate.xnor',
  modeSingle: 'de.mode.single',
  modeHalfAdder: 'de.mode.half-adder',
  truthTableGenerate: 'de.truth-table.generate',
  toolbarReset: 'de.toolbar.reset',
} as const

const ALL_DE_TARGETS = Object.values(DE_TARGET_IDS) as [string, ...string[]]
export const DeTargetIdSchema = z.enum(ALL_DE_TARGETS)

const t = (id: string, label: string): TargetSpec => ({
  id,
  label,
  kind: 'dom',
  ghostActions: ['click', 'point'],
})

const deTargets: TargetSpec[] = [
  t(DE_TARGET_IDS.switchA, 'Input switch A'),
  t(DE_TARGET_IDS.switchB, 'Input switch B'),
  t(DE_TARGET_IDS.gateAnd, 'AND gate'),
  t(DE_TARGET_IDS.gateOr, 'OR gate'),
  t(DE_TARGET_IDS.gateNot, 'NOT gate'),
  t(DE_TARGET_IDS.gateNand, 'NAND gate'),
  t(DE_TARGET_IDS.gateNor, 'NOR gate'),
  t(DE_TARGET_IDS.gateXor, 'XOR gate'),
  t(DE_TARGET_IDS.gateXnor, 'XNOR gate'),
  t(DE_TARGET_IDS.modeSingle, 'Single Gate mode'),
  t(DE_TARGET_IDS.modeHalfAdder, 'Half-Adder circuit mode'),
  t(DE_TARGET_IDS.truthTableGenerate, 'Generate truth table'),
  t(DE_TARGET_IDS.toolbarReset, 'Reset circuit'),
]

export const DE_ACTION_TYPES = [
  'select_gate',
  'select_mode',
  'toggle_input',
  'generate_truth_table',
  'reset_circuit',
] as const

const target = DeTargetIdSchema
export const DeActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('select_gate'), target, gate: DeGateTypeSchema }).strict(),
  z.object({ type: z.literal('select_mode'), target, mode: DeModeSchema }).strict(),
  z.object({ type: z.literal('toggle_input'), target, input: z.enum(['a', 'b']) }).strict(),
  z.object({ type: z.literal('generate_truth_table'), target }).strict(),
  z.object({ type: z.literal('reset_circuit'), target }).strict(),
])
export type DeAction = z.infer<typeof DeActionSchema>

export const DIGITAL_ELECTRONICS_CAPABILITIES: SimulatorCapabilities = {
  id: 'digital-electronics-sim',
  label: 'Digital Electronics simulator',
  status: 'available',
  targets: deTargets,
  neutralTargets: [DE_TARGET_IDS.toolbarReset],
  actions: DE_ACTION_TYPES,
  fields: {
    mode: { type: 'enum', values: DE_MODES, description: 'Simulator workspace mode' },
    'gate.type': { type: 'enum', values: DE_GATE_TYPES, description: 'Currently selected logic gate' },
    'gate.testedCount': {
      type: 'number',
      min: 0,
      max: 4,
      description: 'Distinct input combinations tested for the current gate or half-adder',
    },
    'input.a': { type: 'number', min: 0, max: 1, description: 'Binary value of input switch A (0 or 1)' },
    'input.b': { type: 'number', min: 0, max: 1, description: 'Binary value of input switch B (0 or 1)' },
    'output.value': {
      type: 'number',
      min: 0,
      max: 1,
      nullable: true,
      description: 'Single-gate output value (0 or 1)',
    },
    'output.sum': {
      type: 'number',
      min: 0,
      max: 1,
      nullable: true,
      description: 'Half-Adder Sum output (A XOR B)',
    },
    'output.carry': {
      type: 'number',
      min: 0,
      max: 1,
      nullable: true,
      description: 'Half-Adder Carry output (A AND B)',
    },
    'circuit.valid': { type: 'boolean', description: 'Whether the active circuit configuration passes validation' },
    'truthTable.generated': {
      type: 'boolean',
      description: 'Whether the truth table for the active circuit has been generated',
    },
  },
}
