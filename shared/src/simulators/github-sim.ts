import type { SimulatorCapabilities, TargetSpec } from '../capabilities'

/**
 * Contract for Sherpa's GitHub-style practice simulator ("github-sim").
 * An original, simplified React DOM simulator of a hosted Git repository.
 * It is not affiliated with GitHub, never contacts github.com and never
 * writes anywhere: every branch, commit, pull request and issue is local state.
 *
 * Added on feat/frontend-ux (Member 2). This is a shared-contract change: please review.
 */

export const GH_TARGET_IDS = {
  repoStar: 'gh.repo.star',
  repoWatch: 'gh.repo.watch',
  repoFork: 'gh.repo.fork',
  tabCode: 'gh.tab.code',
  tabIssues: 'gh.tab.issues',
  tabPulls: 'gh.tab.pulls',
  tabActions: 'gh.tab.actions',
  tabReleases: 'gh.tab.releases',
  branchMenu: 'gh.branch.menu',
  branchInput: 'gh.branch.input',
  branchCreate: 'gh.branch.create',
  branchOptionMain: 'gh.branch.option-main',
  branchOption: 'gh.branch.option',
  codeHistory: 'gh.code.history',
  codeMenu: 'gh.code.menu',
  codeCloneCopy: 'gh.code.clone-copy',
  compareBanner: 'gh.pr.compare-banner',
  fileReadme: 'gh.files.readme',
  fileApp: 'gh.files.app',
  fileWorkflow: 'gh.files.workflow',
  fileLicense: 'gh.files.license',
  fileEdit: 'gh.file.edit',
  fileClose: 'gh.file.close',
  editor: 'gh.editor',
  editorCancel: 'gh.editor.cancel',
  commitOpen: 'gh.commit.open',
  commitMessage: 'gh.commit.message',
  commitConfirm: 'gh.commit.confirm',
  commitCancel: 'gh.commit.cancel',
  issuesNew: 'gh.issues.new',
  issuesItemOne: 'gh.issues.item-1',
  issuesItem: 'gh.issues.item',
  issueTitle: 'gh.issue.title',
  issueBody: 'gh.issue.body',
  issueAssignSelf: 'gh.issue.assign-self',
  issueLabels: 'gh.issue.labels',
  issueLabelBug: 'gh.issue.label-bug',
  issueLabelDocs: 'gh.issue.label-documentation',
  issueLabelGoodFirst: 'gh.issue.label-good-first-issue',
  issueSubmit: 'gh.issue.submit',
  issueComment: 'gh.issue.comment',
  issueClose: 'gh.issue.close',
  pullsItem: 'gh.pulls.item',
  prTitle: 'gh.pr.title',
  prBody: 'gh.pr.body',
  prCreate: 'gh.pr.create',
  prTabConversation: 'gh.pr.tab-conversation',
  prTabChecks: 'gh.pr.tab-checks',
  prTabFiles: 'gh.pr.tab-files',
  prComment: 'gh.pr.comment',
  prCommentSubmit: 'gh.pr.comment-submit',
  prMerge: 'gh.pr.merge',
  prMergeConfirm: 'gh.pr.merge-confirm',
  prDeleteBranch: 'gh.pr.delete-branch',
  actionsRun: 'gh.actions.run',
  releasesNew: 'gh.releases.new',
  releaseTag: 'gh.release.tag',
  releaseTitle: 'gh.release.title',
  releaseNotes: 'gh.release.notes',
  releasePublish: 'gh.release.publish',
} as const
export type GhTargetId = (typeof GH_TARGET_IDS)[keyof typeof GH_TARGET_IDS]

export type GhView =
  | 'code'
  | 'commits'
  | 'issues'
  | 'issue-new'
  | 'issue'
  | 'pulls'
  | 'pull-new'
  | 'pull'
  | 'actions'
  | 'releases'
  | 'release-new'
export const GH_VIEWS: readonly GhView[] = [
  'code',
  'commits',
  'issues',
  'issue-new',
  'issue',
  'pulls',
  'pull-new',
  'pull',
  'actions',
  'releases',
  'release-new',
]
export type GhPrTab = 'conversation' | 'checks' | 'files'
export const GH_LABELS = ['bug', 'documentation', 'good first issue'] as const
export type GhLabel = (typeof GH_LABELS)[number]

/** Text fields the learner types into; each maps to one target. */
export const GH_TEXT_FIELDS = [
  'branchName',
  'editorDraft',
  'commitMessage',
  'prTitle',
  'prBody',
  'prComment',
  'issueTitle',
  'issueBody',
  'issueComment',
  'releaseTag',
  'releaseTitle',
  'releaseNotes',
] as const
export type GhTextField = (typeof GH_TEXT_FIELDS)[number]

export interface GhCommit {
  id: string
  message: string
  author: string
  /** Paths changed by this commit. */
  files: string[]
}

export interface GhBranch {
  name: string
  files: Record<string, string>
  commits: GhCommit[]
  /** True once the learner (or the seed) pushed commits that main doesn't have. */
  aheadOfMain: boolean
}

export interface GhIssue {
  number: number
  title: string
  body: string
  labels: GhLabel[]
  assignee: string | null
  state: 'open' | 'closed'
  comments: string[]
  closedByPull: number | null
}

export interface GhPull {
  number: number
  title: string
  body: string
  head: string
  base: string
  status: 'open' | 'merged'
  comments: string[]
  branchDeleted: boolean
  /** Issue numbers this PR closes when merged ("Fixes #1"). */
  closes: number[]
  viewedChecks: boolean
  viewedFiles: boolean
}

export interface GhRun {
  id: number
  branch: string
  commit: string
  title: string
  status: 'passed'
}

export interface GhRelease {
  tag: string
  title: string
  notes: string
}

export interface GhActionResult {
  type: string
  target: string
  ok: boolean
  message?: string
}

export interface GhState {
  version: 1
  view: GhView
  currentBranch: string
  branches: GhBranch[]
  branchMenuOpen: boolean
  codeMenuOpen: boolean
  cloneCopied: boolean
  openPath: string | null
  editing: boolean
  commitDialogOpen: boolean
  learnerCommits: { branch: string; message: string }[]
  starred: boolean
  watching: boolean
  forked: boolean
  issues: GhIssue[]
  openIssue: number | null
  labelMenuOpen: boolean
  newIssueLabels: GhLabel[]
  newIssueAssigned: boolean
  pulls: GhPull[]
  openPull: number | null
  compareBranch: string | null
  prTab: GhPrTab
  mergeConfirming: boolean
  runs: GhRun[]
  runOpen: number | null
  releases: GhRelease[]
  nextNumber: number
  text: Record<GhTextField, string>
  lastAction: GhActionResult | null
  revision: number
}

export type GhAction =
  | { type: 'navigate'; target: string; view: 'code' | 'issues' | 'pulls' | 'actions' | 'releases' }
  | { type: 'toggle_star'; target: string }
  | { type: 'toggle_watch'; target: string }
  | { type: 'fork'; target: string }
  | { type: 'toggle_branch_menu'; target: string }
  | { type: 'switch_branch'; target: string; branch: string }
  | { type: 'create_branch'; target: string }
  | { type: 'view_history'; target: string }
  | { type: 'toggle_code_menu'; target: string }
  | { type: 'copy_clone_url'; target: string }
  | { type: 'open_file'; target: string; path: string }
  | { type: 'close_file'; target: string }
  | { type: 'start_edit'; target: string }
  | { type: 'cancel_edit'; target: string }
  | { type: 'set_text'; target: string; field: GhTextField; value: string }
  | { type: 'open_commit_dialog'; target: string }
  | { type: 'cancel_commit'; target: string }
  | { type: 'commit'; target: string }
  | { type: 'open_compare'; target: string }
  | { type: 'create_pull'; target: string }
  | { type: 'open_pull'; target: string; number: number }
  | { type: 'pr_tab'; target: string; tab: GhPrTab }
  | { type: 'comment_pull'; target: string }
  | { type: 'merge_pull'; target: string }
  | { type: 'confirm_merge'; target: string }
  | { type: 'delete_branch'; target: string }
  | { type: 'new_issue'; target: string }
  | { type: 'toggle_label_menu'; target: string }
  | { type: 'toggle_label'; target: string; label: GhLabel }
  | { type: 'assign_self'; target: string }
  | { type: 'submit_issue'; target: string }
  | { type: 'open_issue'; target: string; number: number }
  | { type: 'close_issue'; target: string }
  | { type: 'open_run'; target: string; id: number }
  | { type: 'new_release'; target: string }
  | { type: 'publish_release'; target: string }

export const GH_ACTION_TYPES = [
  'navigate',
  'toggle_star',
  'toggle_watch',
  'fork',
  'toggle_branch_menu',
  'switch_branch',
  'create_branch',
  'view_history',
  'toggle_code_menu',
  'copy_clone_url',
  'open_file',
  'close_file',
  'start_edit',
  'cancel_edit',
  'set_text',
  'open_commit_dialog',
  'cancel_commit',
  'commit',
  'open_compare',
  'create_pull',
  'open_pull',
  'pr_tab',
  'comment_pull',
  'merge_pull',
  'confirm_merge',
  'delete_branch',
  'new_issue',
  'toggle_label_menu',
  'toggle_label',
  'assign_self',
  'submit_issue',
  'open_issue',
  'close_issue',
  'open_run',
  'new_release',
  'publish_release',
] as const

const ids = GH_TARGET_IDS
const dom = (id: GhTargetId, label: string, ghost: TargetSpec['ghostActions'] = ['click', 'point']): TargetSpec => ({
  id,
  label,
  kind: 'dom',
  ghostActions: ghost,
})
const typed = (id: GhTargetId, label: string) => dom(id, label, ['type', 'point', 'click'])

const ghTargets: TargetSpec[] = [
  dom(ids.repoStar, 'Star button'),
  dom(ids.repoWatch, 'Watch button'),
  dom(ids.repoFork, 'Fork button'),
  dom(ids.tabCode, 'Code tab'),
  dom(ids.tabIssues, 'Issues tab'),
  dom(ids.tabPulls, 'Pull requests tab'),
  dom(ids.tabActions, 'Actions tab'),
  dom(ids.tabReleases, 'Releases tab'),
  dom(ids.branchMenu, 'Branch menu'),
  typed(ids.branchInput, 'Branch name field'),
  dom(ids.branchCreate, 'Create branch'),
  dom(ids.branchOptionMain, 'main branch option'),
  dom(ids.branchOption, 'Branch option'),
  dom(ids.codeHistory, 'Commit history link'),
  dom(ids.codeMenu, 'Code (clone) menu'),
  dom(ids.codeCloneCopy, 'Copy clone URL'),
  dom(ids.compareBanner, 'Compare & pull request banner'),
  dom(ids.fileReadme, 'README.md'),
  dom(ids.fileApp, 'src/app.js'),
  dom(ids.fileWorkflow, '.github/workflows/ci.yml'),
  dom(ids.fileLicense, 'LICENSE'),
  dom(ids.fileEdit, 'Edit file (pencil)'),
  dom(ids.fileClose, 'Back to files'),
  typed(ids.editor, 'File editor'),
  dom(ids.editorCancel, 'Cancel edit'),
  dom(ids.commitOpen, 'Commit changes…'),
  typed(ids.commitMessage, 'Commit message'),
  dom(ids.commitConfirm, 'Commit changes (confirm)'),
  dom(ids.commitCancel, 'Cancel commit'),
  dom(ids.issuesNew, 'New issue'),
  dom(ids.issuesItemOne, 'Issue #1'),
  dom(ids.issuesItem, 'Issue in list'),
  typed(ids.issueTitle, 'Issue title'),
  typed(ids.issueBody, 'Issue description'),
  dom(ids.issueAssignSelf, 'Assign yourself'),
  dom(ids.issueLabels, 'Labels menu'),
  dom(ids.issueLabelBug, 'bug label'),
  dom(ids.issueLabelDocs, 'documentation label'),
  dom(ids.issueLabelGoodFirst, 'good first issue label'),
  dom(ids.issueSubmit, 'Submit new issue'),
  typed(ids.issueComment, 'Issue comment'),
  dom(ids.issueClose, 'Close issue'),
  dom(ids.pullsItem, 'Pull request in list'),
  typed(ids.prTitle, 'Pull request title'),
  typed(ids.prBody, 'Pull request description'),
  dom(ids.prCreate, 'Create pull request'),
  dom(ids.prTabConversation, 'Conversation tab'),
  dom(ids.prTabChecks, 'Checks tab'),
  dom(ids.prTabFiles, 'Files changed tab'),
  typed(ids.prComment, 'Pull request comment'),
  dom(ids.prCommentSubmit, 'Comment button'),
  dom(ids.prMerge, 'Merge pull request'),
  dom(ids.prMergeConfirm, 'Confirm merge'),
  dom(ids.prDeleteBranch, 'Delete branch'),
  dom(ids.actionsRun, 'Workflow run'),
  dom(ids.releasesNew, 'Draft a new release'),
  typed(ids.releaseTag, 'Release tag'),
  typed(ids.releaseTitle, 'Release title'),
  typed(ids.releaseNotes, 'Release notes'),
  dom(ids.releasePublish, 'Publish release'),
]

const bool = (description: string) => ({ type: 'boolean', description }) as const
const num = (description: string, max = 1000) => ({ type: 'number', min: 0, max, description }) as const
const str = (description: string) => ({ type: 'string', maxLength: 80, nullable: true, description }) as const

export const GITHUB_CAPABILITIES: SimulatorCapabilities = {
  id: 'github-sim',
  label: 'GitHub-style practice simulator',
  status: 'available',
  targets: ghTargets,
  /** Moving between tabs and opening the clone menu is never a mistake. */
  neutralTargets: [ids.tabCode, ids.tabIssues, ids.tabPulls, ids.tabActions, ids.tabReleases, ids.fileClose],
  actions: GH_ACTION_TYPES,
  fields: {
    view: { type: 'enum', values: GH_VIEWS, description: 'Current page' },
    'branch.current': str('Branch being viewed'),
    'branch.count': num('Number of branches', 50),
    'branch.lastCreated': str('Most recently created branch'),
    'file.open': str('Path of the open file'),
    'editor.active': bool('File editor is open'),
    'editor.typoFixed': bool('The README typo is fixed in the editor draft'),
    'commitDialog.open': bool('Commit dialog is open'),
    'commit.count': num('Commits made by the learner'),
    'lastCommit.branch': str('Branch of the learner’s last commit'),
    'lastCommit.hasMessage': bool('Last commit has a descriptive message (8+ characters)'),
    'readme.fixedOnBranch': bool('README typo fixed in the current branch'),
    'readme.fixedOnMain': bool('README typo fixed on main'),
    'clone.copied': bool('Clone URL copied'),
    'repo.starred': bool('Repository starred'),
    'repo.watching': bool('Watching repository'),
    'repo.forked': bool('Repository forked'),
    'pr.count': num('Pull requests opened'),
    'pr.status': { type: 'enum', values: ['none', 'open', 'merged'], description: 'Latest pull request status' },
    'pr.tab': { type: 'enum', values: ['conversation', 'checks', 'files'], description: 'Pull request tab' },
    'pr.head': str('Head branch of the latest pull request'),
    'pr.commentCount': num('Comments on the latest pull request'),
    'pr.closesIssueOne': bool('Latest pull request closes issue #1'),
    'pr.checksViewed': bool('Checks tab opened on the latest pull request'),
    'pr.filesViewed': bool('Files changed tab opened on the latest pull request'),
    'pr.branchDeleted': bool('Head branch deleted after merge'),
    'issue.count': num('Issues in the repository'),
    'issue.latestNumber': num('Number of the newest issue', 10_000),
    'issue.latestHasDocsLabel': bool('Newest issue has the documentation label'),
    'issue.latestAssigned': bool('Newest issue is assigned'),
    'issue.latestState': { type: 'enum', values: ['none', 'open', 'closed'], description: 'Newest learner issue state' },
    'issue.openNumber': num('Issue page currently open (0 = none)', 10_000),
    'issueDraft.hasTitle': bool('The new-issue form has a title (3+ characters)'),
    'issueDraft.hasDocsLabel': bool('The new-issue form has the documentation label'),
    'issueDraft.assigned': bool('The new-issue form is assigned'),
    'issueOne.state': { type: 'enum', values: ['open', 'closed'], description: 'State of issue #1' },
    'actions.runOpen': bool('A workflow run log is open'),
    'actions.runCount': num('Workflow runs'),
    'release.count': num('Releases published'),
    'release.latestTag': str('Tag of the newest release'),
  },
}
