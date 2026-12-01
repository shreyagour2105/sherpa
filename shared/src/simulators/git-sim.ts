import type { SimulatorCapabilities, TargetSpec } from '../capabilities'

/**
 * Contract for the Sherpa Git CLI practice simulator ("git-sim").
 * Deterministic local Git simulation — never executes real shell commands.
 */

export const GIT_TARGET_IDS = {
  terminalInput: 'git.terminal.input',
  terminalOutput: 'git.terminal.output',
  fileEditorInput: 'git.editor.input',
  fileEditorSave: 'git.editor.save',
  fileEditorNew: 'git.editor.new',
  statusPanel: 'git.panel.status',
  graphPanel: 'git.panel.graph',
  remotePanel: 'git.panel.remote',
} as const

const TARGETS: TargetSpec[] = [
  { id: GIT_TARGET_IDS.terminalInput, label: 'Git command input', kind: 'dom', ghostActions: ['type', 'click'] },
  { id: GIT_TARGET_IDS.terminalOutput, label: 'Terminal output', kind: 'dom', ghostActions: ['point'] },
  { id: GIT_TARGET_IDS.fileEditorInput, label: 'Working file editor', kind: 'dom', ghostActions: ['type', 'click'] },
  { id: GIT_TARGET_IDS.fileEditorSave, label: 'Save file to working tree', kind: 'dom', ghostActions: ['click'] },
  { id: GIT_TARGET_IDS.fileEditorNew, label: 'Create new file', kind: 'dom', ghostActions: ['click'] },
  { id: GIT_TARGET_IDS.statusPanel, label: 'Staging and working tree inspector', kind: 'dom', ghostActions: ['point'] },
  { id: GIT_TARGET_IDS.graphPanel, label: 'Commit graph', kind: 'dom', ghostActions: ['point'] },
  { id: GIT_TARGET_IDS.remotePanel, label: 'Simulated remote origin', kind: 'dom', ghostActions: ['point'] },
]

export const GIT_CAPABILITIES: SimulatorCapabilities = {
  id: 'git-sim',
  label: 'Git CLI Practice Terminal',
  status: 'available',
  neutralTargets: [GIT_TARGET_IDS.terminalOutput, GIT_TARGET_IDS.statusPanel, GIT_TARGET_IDS.graphPanel, GIT_TARGET_IDS.remotePanel],
  actions: ['run_command', 'edit_file'],
  fields: {
    'git.initialized': { type: 'boolean', description: 'Whether git init or clone has run' },
    'git.workingFileCount': { type: 'number', min: 0, max: 100, description: 'Files in working directory' },
    'git.untrackedCount': { type: 'number', min: 0, max: 100, description: 'Untracked files in working directory' },
    'git.modifiedCount': { type: 'number', min: 0, max: 100, description: 'Tracked files modified in working directory' },
    'git.stagedCount': { type: 'number', min: 0, max: 100, description: 'Files staged for next commit' },
    'git.commitCount': { type: 'number', min: 0, max: 1000, description: 'Total commits in repository' },
    'git.branchCount': { type: 'number', min: 0, max: 100, description: 'Total local branches' },
    'git.currentBranch': { type: 'string', maxLength: 100, description: 'Currently checked out branch' },
    'git.headTarget': { type: 'string', maxLength: 100, nullable: true, description: 'Commit ID pointed to by HEAD' },
    'git.statusChecked': { type: 'boolean', description: 'Whether git status was run' },
    'git.diffChecked': { type: 'boolean', description: 'Whether git diff was run' },
    'git.logChecked': { type: 'boolean', description: 'Whether git log was run' },
    'git.mergedCount': { type: 'number', min: 0, max: 100, description: 'Branches merged' },
    'git.remoteConfigured': { type: 'boolean', description: 'Whether origin remote is configured' },
    'git.cloned': { type: 'boolean', description: 'Whether repo was cloned from origin' },
    'git.fetched': { type: 'boolean', description: 'Whether git fetch was run' },
    'git.pushedCount': { type: 'number', min: 0, max: 100, description: 'Number of pushes to origin' },
  },
  targets: TARGETS,
}

export interface GitCommitNode {
  id: string
  message: string
  parents: string[]
  files: Record<string, string>
  timestamp: string
}

export interface GitTerminalEntry {
  command: string
  output: string
  ok: boolean
}

export interface GitState {
  version: 1
  initialized: boolean
  workingTree: Record<string, string>
  stagingArea: Record<string, string>
  branches: Record<string, string | null>
  currentBranch: string
  commits: GitCommitNode[]
  activeFile: string
  statusChecked: boolean
  diffChecked: boolean
  logChecked: boolean
  mergedCount: number
  remoteUrl: string | null
  remoteBranches: Record<string, string | null>
  cloned: boolean
  fetched: boolean
  pushedCount: number
  terminalHistory: GitTerminalEntry[]
  lastAction: { type: string; target: string } | null
  revision: number
}

export type GitAction =
  | { type: 'run_command'; target: string; command: string }
  | { type: 'edit_file'; target: string; path: string; content: string }
