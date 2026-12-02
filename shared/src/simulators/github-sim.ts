import type { SimulatorCapabilities, TargetSpec } from '../capabilities'

/**
 * Contract for the Sherpa GitHub practice simulator ("github-sim").
 * Simulates repository navigation, Markdown editing, branching, commits,
 * issues, pull requests, diffs, reviews, and merges locally in-browser.
 */

export const GITHUB_TARGET_IDS = {
  repoExplorer: 'github.repo.explorer',
  fileTreeReadme: 'github.file.readme',
  fileTreeGuide: 'github.file.guide',
  fileTreeSrc: 'github.file.src',
  branchSelector: 'github.branch.selector',
  branchInput: 'github.branch.input',
  branchCreate: 'github.branch.create',
  editorToggle: 'github.editor.toggle',
  editorTextarea: 'github.editor.textarea',
  editorPreviewTab: 'github.editor.preview',
  commitMessage: 'github.commit.message',
  commitSubmit: 'github.commit.submit',
  tabCode: 'github.tab.code',
  tabIssues: 'github.tab.issues',
  tabPulls: 'github.tab.pulls',
  issueTitle: 'github.issue.title',
  issueBody: 'github.issue.body',
  issueLabelBug: 'github.issue.label-bug',
  issueLabelDocs: 'github.issue.label-docs',
  issueSubmit: 'github.issue.submit',
  prNew: 'github.pr.new',
  prBase: 'github.pr.base',
  prCompare: 'github.pr.compare',
  prTitle: 'github.pr.title',
  prBody: 'github.pr.body',
  prSubmit: 'github.pr.submit',
  prFilesTab: 'github.pr.files-tab',
  prCommentInput: 'github.pr.comment-input',
  prCommentSubmit: 'github.pr.comment-submit',
  prApprove: 'github.pr.approve',
  prMerge: 'github.pr.merge',
  prDeleteBranch: 'github.pr.delete-branch',
} as const

const TARGETS: TargetSpec[] = [
  { id: GITHUB_TARGET_IDS.repoExplorer, label: 'Repository file explorer', kind: 'dom', ghostActions: ['point', 'click'] },
  { id: GITHUB_TARGET_IDS.fileTreeReadme, label: 'README.md file', kind: 'dom', ghostActions: ['click', 'point'] },
  { id: GITHUB_TARGET_IDS.fileTreeGuide, label: 'CONTRIBUTING.md file', kind: 'dom', ghostActions: ['click', 'point'] },
  { id: GITHUB_TARGET_IDS.fileTreeSrc, label: 'src/index.ts file', kind: 'dom', ghostActions: ['click', 'point'] },
  { id: GITHUB_TARGET_IDS.branchSelector, label: 'Branch selector', kind: 'dom', ghostActions: ['click', 'select'] },
  { id: GITHUB_TARGET_IDS.branchInput, label: 'New branch name', kind: 'dom', ghostActions: ['type', 'click'] },
  { id: GITHUB_TARGET_IDS.branchCreate, label: 'Create branch button', kind: 'dom', ghostActions: ['click'] },
  { id: GITHUB_TARGET_IDS.editorToggle, label: 'Edit file button', kind: 'dom', ghostActions: ['click'] },
  { id: GITHUB_TARGET_IDS.editorTextarea, label: 'File editor', kind: 'dom', ghostActions: ['type', 'click'] },
  { id: GITHUB_TARGET_IDS.editorPreviewTab, label: 'Markdown preview tab', kind: 'dom', ghostActions: ['click'] },
  { id: GITHUB_TARGET_IDS.commitMessage, label: 'Commit message input', kind: 'dom', ghostActions: ['type', 'click'] },
  { id: GITHUB_TARGET_IDS.commitSubmit, label: 'Commit changes button', kind: 'dom', ghostActions: ['click'] },
  { id: GITHUB_TARGET_IDS.tabCode, label: 'Code tab', kind: 'dom', ghostActions: ['click'] },
  { id: GITHUB_TARGET_IDS.tabIssues, label: 'Issues tab', kind: 'dom', ghostActions: ['click'] },
  { id: GITHUB_TARGET_IDS.tabPulls, label: 'Pull requests tab', kind: 'dom', ghostActions: ['click'] },
  { id: GITHUB_TARGET_IDS.issueTitle, label: 'Issue title input', kind: 'dom', ghostActions: ['type', 'click'] },
  { id: GITHUB_TARGET_IDS.issueBody, label: 'Issue description input', kind: 'dom', ghostActions: ['type', 'click'] },
  { id: GITHUB_TARGET_IDS.issueLabelBug, label: 'bug label', kind: 'dom', ghostActions: ['click'] },
  { id: GITHUB_TARGET_IDS.issueLabelDocs, label: 'documentation label', kind: 'dom', ghostActions: ['click'] },
  { id: GITHUB_TARGET_IDS.issueSubmit, label: 'Submit new issue', kind: 'dom', ghostActions: ['click'] },
  { id: GITHUB_TARGET_IDS.prNew, label: 'New pull request button', kind: 'dom', ghostActions: ['click'] },
  { id: GITHUB_TARGET_IDS.prBase, label: 'Base branch selector', kind: 'dom', ghostActions: ['select', 'click'] },
  { id: GITHUB_TARGET_IDS.prCompare, label: 'Compare branch selector', kind: 'dom', ghostActions: ['select', 'click'] },
  { id: GITHUB_TARGET_IDS.prTitle, label: 'Pull request title', kind: 'dom', ghostActions: ['type', 'click'] },
  { id: GITHUB_TARGET_IDS.prBody, label: 'Pull request description', kind: 'dom', ghostActions: ['type', 'click'] },
  { id: GITHUB_TARGET_IDS.prSubmit, label: 'Create pull request', kind: 'dom', ghostActions: ['click'] },
  { id: GITHUB_TARGET_IDS.prFilesTab, label: 'Files changed tab', kind: 'dom', ghostActions: ['click'] },
  { id: GITHUB_TARGET_IDS.prCommentInput, label: 'Review comment input', kind: 'dom', ghostActions: ['type', 'click'] },
  { id: GITHUB_TARGET_IDS.prCommentSubmit, label: 'Add review comment', kind: 'dom', ghostActions: ['click'] },
  { id: GITHUB_TARGET_IDS.prApprove, label: 'Approve pull request', kind: 'dom', ghostActions: ['click'] },
  { id: GITHUB_TARGET_IDS.prMerge, label: 'Merge pull request', kind: 'dom', ghostActions: ['click'] },
  { id: GITHUB_TARGET_IDS.prDeleteBranch, label: 'Delete branch', kind: 'dom', ghostActions: ['click'] },
]

export const GITHUB_CAPABILITIES: SimulatorCapabilities = {
  id: 'github-sim',
  label: 'GitHub Practice Repository',
  status: 'available',
  neutralTargets: [GITHUB_TARGET_IDS.repoExplorer, GITHUB_TARGET_IDS.tabCode],
  actions: [
    'open_file',
    'switch_tab',
    'preview_markdown',
    'create_branch',
    'switch_branch',
    'edit_file',
    'commit_changes',
    'create_issue',
    'open_pr',
    'view_diff',
    'comment_pr',
    'approve_pr',
    'merge_pr',
    'delete_branch',
  ],
  fields: {
    'repo.currentFile': { type: 'string', maxLength: 200, description: 'Currently viewed file path' },
    'repo.currentBranch': { type: 'string', maxLength: 100, description: 'Active repository branch' },
    'repo.branchCount': { type: 'number', min: 1, max: 100, description: 'Total number of branches' },
    'repo.activeTab': { type: 'enum', values: ['code', 'issues', 'pulls'], description: 'Active repository tab' },
    'repo.previewOpen': { type: 'boolean', description: 'Whether Markdown preview is open' },
    'repo.editedFile': { type: 'boolean', description: 'Whether the open file has unsaved edits' },
    'repo.commitCount': { type: 'number', min: 0, max: 1000, description: 'Total commits in practice repo' },
    'repo.issueCount': { type: 'number', min: 0, max: 1000, description: 'Total issues created' },
    'repo.issueLabelCount': { type: 'number', min: 0, max: 100, description: 'Labels applied across issues' },
    'repo.prCount': { type: 'number', min: 0, max: 1000, description: 'Total pull requests created' },
    'repo.prOpenCount': { type: 'number', min: 0, max: 1000, description: 'Open pull requests' },
    'repo.prDiffViewed': { type: 'boolean', description: 'Whether Files changed diff was viewed' },
    'repo.prCommentCount': { type: 'number', min: 0, max: 1000, description: 'Review comments added to PRs' },
    'repo.prApproved': { type: 'boolean', description: 'Whether a PR has been approved' },
    'repo.prMerged': { type: 'boolean', description: 'Whether a PR has been merged' },
    'repo.deletedBranchCount': { type: 'number', min: 0, max: 100, description: 'Branches deleted after merge' },
    'repo.mainCommitCount': { type: 'number', min: 0, max: 1000, description: 'Commits on main branch' },
  },
  targets: TARGETS,
}

export interface GithubCommit {
  id: string
  branch: string
  message: string
  file: string
  timestamp: string
}

export interface GithubIssue {
  number: number
  title: string
  body: string
  labels: string[]
  status: 'open' | 'closed'
}

export interface GithubPullRequest {
  number: number
  title: string
  body: string
  base: string
  compare: string
  status: 'open' | 'merged'
  approved: boolean
  comments: string[]
  changedFile: string
  beforeContent: string
  afterContent: string
}

export interface GithubState {
  version: 1
  activeTab: 'code' | 'issues' | 'pulls'
  currentBranch: string
  branches: Record<string, Record<string, string>>
  currentFile: string
  editing: boolean
  draftContent: string
  previewOpen: boolean
  commits: GithubCommit[]
  issues: GithubIssue[]
  pullRequests: GithubPullRequest[]
  selectedPrNumber: number | null
  prDiffViewed: boolean
  deletedBranchCount: number
  lastAction: { type: string; target: string } | null
  revision: number
}

export type GithubAction =
  | { type: 'open_file'; target: string; path: string }
  | { type: 'switch_tab'; target: string; tab: 'code' | 'issues' | 'pulls' }
  | { type: 'preview_markdown'; target: string; open: boolean }
  | { type: 'create_branch'; target: string; name: string }
  | { type: 'switch_branch'; target: string; name: string }
  | { type: 'edit_file'; target: string; content: string }
  | { type: 'commit_changes'; target: string; message: string }
  | { type: 'create_issue'; target: string; title: string; body: string; labels: string[] }
  | { type: 'open_pr'; target: string; base: string; compare: string; title: string; body: string }
  | { type: 'view_diff'; target: string; prNumber: number }
  | { type: 'comment_pr'; target: string; prNumber: number; comment: string }
  | { type: 'approve_pr'; target: string; prNumber: number }
  | { type: 'merge_pr'; target: string; prNumber: number }
  | { type: 'delete_branch'; target: string; name: string }
