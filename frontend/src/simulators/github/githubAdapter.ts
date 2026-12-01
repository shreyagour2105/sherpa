import {
  GITHUB_CAPABILITIES,
  GITHUB_TARGET_IDS,
  type FieldSpec,
  type GhostActionType,
  type GithubAction,
  type GithubState,
  type SimulatorCapabilities,
  type TargetSpec,
} from '@sherpa/shared'
import type { SimulatorAdapter } from '../../engine/simulatorAdapter'
import { applyGithubAction, createInitialGithubState, githubFields } from './githubReducer'

const INPUT_TARGETS = new Set<string>([
  GITHUB_TARGET_IDS.branchInput,
  GITHUB_TARGET_IDS.editorTextarea,
  GITHUB_TARGET_IDS.commitMessage,
  GITHUB_TARGET_IDS.issueTitle,
  GITHUB_TARGET_IDS.issueBody,
  GITHUB_TARGET_IDS.prTitle,
  GITHUB_TARGET_IDS.prBody,
  GITHUB_TARGET_IDS.prCommentInput,
])

const SELECT_TARGETS = new Set<string>([
  GITHUB_TARGET_IDS.branchSelector,
  GITHUB_TARGET_IDS.prBase,
  GITHUB_TARGET_IDS.prCompare,
])

function ghostActionsForTarget(id: string): readonly GhostActionType[] {
  if (INPUT_TARGETS.has(id)) return ['type', 'point']
  if (SELECT_TARGETS.has(id)) return ['select', 'click', 'point']
  return ['click', 'point']
}

const normalizedTargets: TargetSpec[] = GITHUB_CAPABILITIES.targets.map((target) => ({
  id: target.id,
  label: target.label,
  kind: 'dom',
  ghostActions: ghostActionsForTarget(target.id),
}))

const normalizedFields: Record<string, FieldSpec> = {
  'repo.currentFile': { type: 'string', maxLength: 200, description: 'Currently open file path' },
  'repo.currentBranch': { type: 'string', maxLength: 100, description: 'Currently checked-out branch' },
  'repo.branchCount': { type: 'number', min: 1, max: 100, description: 'Number of branches in the repository' },
  'repo.activeTab': { type: 'enum', values: ['code', 'issues', 'pulls'], description: 'Active repository tab' },
  'repo.previewOpen': { type: 'boolean', description: 'Whether Markdown preview is open' },
  'repo.editedFile': { type: 'boolean', description: 'Whether the current file has uncommitted edits' },
  'repo.commitCount': { type: 'number', min: 0, max: 1000, description: 'Total commits across branches' },
  'repo.issueCount': { type: 'number', min: 0, max: 1000, description: 'Total issues created' },
  'repo.issueLabelCount': { type: 'number', min: 0, max: 1000, description: 'Total labels applied across issues' },
  'repo.prCount': { type: 'number', min: 0, max: 1000, description: 'Total pull requests' },
  'repo.prOpenCount': { type: 'number', min: 0, max: 1000, description: 'Open pull requests' },
  'repo.prDiffViewed': { type: 'boolean', description: 'Whether the PR Files changed diff was viewed' },
  'repo.prCommentCount': { type: 'number', min: 0, max: 1000, description: 'Total review comments across PRs' },
  'repo.prApproved': { type: 'boolean', description: 'Whether the selected PR is approved' },
  'repo.prMerged': { type: 'boolean', description: 'Whether any PR has been merged' },
  'repo.deletedBranchCount': { type: 'number', min: 0, max: 1000, description: 'Number of deleted branches' },
  'repo.mainCommitCount': { type: 'number', min: 0, max: 1000, description: 'Commits on the main branch' },
}

export const githubCapabilities: SimulatorCapabilities = {
  id: 'github-sim',
  label: 'GitHub practice simulator',
  status: 'available',
  targets: normalizedTargets,
  neutralTargets: [],
  actions: GITHUB_CAPABILITIES.actions,
  fields: normalizedFields,
}

export const githubAdapter: SimulatorAdapter<GithubState, GithubAction> = {
  id: 'github-sim',
  capabilities: githubCapabilities,
  createInitialState: createInitialGithubState,
  applyAction: applyGithubAction,
  getFields: githubFields,
  getLastAction: (state) => (state.lastAction ? { ...state.lastAction, ok: true } : null),
}
