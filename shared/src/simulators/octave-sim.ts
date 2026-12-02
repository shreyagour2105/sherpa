import type { SimulatorCapabilities, TargetSpec } from '../capabilities'

/**
 * Contract for the Sherpa numerical computing simulator ("octave-sim").
 * An Octave-inspired educational environment supporting a safe, bounded
 * MATLAB-compatible syntax subset evaluated via Math.js.
 */

export const OCTAVE_TARGET_IDS = {
  commandInput: 'octave.command.input',
  commandRun: 'octave.command.run',
  workspacePanel: 'octave.panel.workspace',
  matrixPanel: 'octave.panel.matrix',
  plotPanel: 'octave.panel.plot',
  scriptInput: 'octave.script.input',
  scriptRun: 'octave.script.run',
} as const

const TARGETS: TargetSpec[] = [
  { id: OCTAVE_TARGET_IDS.commandInput, label: 'Command window input', kind: 'dom', ghostActions: ['type', 'click'] },
  { id: OCTAVE_TARGET_IDS.commandRun, label: 'Run command button', kind: 'dom', ghostActions: ['click'] },
  { id: OCTAVE_TARGET_IDS.workspacePanel, label: 'Workspace variable inspector', kind: 'dom', ghostActions: ['point'] },
  { id: OCTAVE_TARGET_IDS.matrixPanel, label: 'Matrix inspector', kind: 'dom', ghostActions: ['point'] },
  { id: OCTAVE_TARGET_IDS.plotPanel, label: 'Figure plot panel', kind: 'dom', ghostActions: ['point'] },
  { id: OCTAVE_TARGET_IDS.scriptInput, label: 'Script editor', kind: 'dom', ghostActions: ['type', 'click'] },
  { id: OCTAVE_TARGET_IDS.scriptRun, label: 'Run script button', kind: 'dom', ghostActions: ['click'] },
]

export const OCTAVE_CAPABILITIES: SimulatorCapabilities = {
  id: 'octave-sim',
  label: 'Octave-Inspired Numerical Workspace',
  status: 'available',
  neutralTargets: [OCTAVE_TARGET_IDS.workspacePanel, OCTAVE_TARGET_IDS.matrixPanel, OCTAVE_TARGET_IDS.plotPanel],
  actions: ['eval_command', 'run_script'],
  fields: {
    'octave.commandCount': { type: 'number', min: 0, max: 10000, description: 'Commands evaluated' },
    'octave.lastResultType': { type: 'enum', values: ['none', 'scalar', 'vector', 'matrix'], description: 'Type of last computed result' },
    'octave.lastResultScalar': { type: 'number', min: -1e12, max: 1e12, nullable: true, description: 'Last scalar result' },
    'octave.variableCount': { type: 'number', min: 0, max: 500, description: 'Variables in workspace' },
    'octave.hasVector': { type: 'boolean', description: 'Whether workspace contains a vector' },
    'octave.hasMatrix': { type: 'boolean', description: 'Whether workspace contains a 2D matrix' },
    'octave.matrixRows': { type: 'number', min: 0, max: 50, description: 'Row count of last matrix' },
    'octave.matrixCols': { type: 'number', min: 0, max: 50, description: 'Column count of last matrix' },
    'octave.indexedCount': { type: 'number', min: 0, max: 1000, description: '1-based indexing operations performed' },
    'octave.solvedLinearCount': { type: 'number', min: 0, max: 1000, description: 'Linear systems solved with backslash' },
    'octave.mathFuncCount': { type: 'number', min: 0, max: 1000, description: 'Built-in math function calls' },
    'octave.plotCount': { type: 'number', min: 0, max: 1000, description: 'Plots generated' },
    'octave.plotHasLabels': { type: 'boolean', description: 'Whether current plot has axis labels or title' },
    'octave.plotPointCount': { type: 'number', min: 0, max: 5000, description: 'Data points in current plot' },
    'octave.lastError': { type: 'string', maxLength: 300, description: 'Last interpreter error message' },
  },
  targets: TARGETS,
}

export type OctaveValue =
  | { kind: 'scalar'; value: number }
  | { kind: 'matrix'; rows: number; cols: number; data: number[][] }

export interface OctavePlotData {
  x: number[]
  y: number[]
  title: string
  xlabel: string
  ylabel: string
}

export interface OctaveHistoryEntry {
  command: string
  output: string
  ok: boolean
}

export interface OctaveState {
  version: 1
  variables: Record<string, OctaveValue>
  history: OctaveHistoryEntry[]
  lastResult: OctaveValue | null
  lastError: string
  indexedCount: number
  solvedLinearCount: number
  mathFuncCount: number
  plot: OctavePlotData | null
  plotCount: number
  lastAction: { type: string; target: string } | null
  revision: number
}

export type OctaveAction =
  | { type: 'eval_command'; target: string; command: string }
  | { type: 'run_script'; target: string; script: string }
