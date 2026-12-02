import type { GithubAction, GithubCommit, GithubIssue, GithubPullRequest, GithubState } from '@sherpa/shared'
import type { FieldMap } from '@sherpa/shared'

const INITIAL_README = `# Plant Waterer

A lightweight TypeScript helper for tracking indoor plant soil moisture and scheduling water reminders.

## Quick start

\`\`\`ts
import { checkMoisture } from './src/index'

console.log(checkMoisture(28))
\`\`\`

## Contributing

Read [CONTRIBUTING.md](./CONTRIBUTING.md) before opening a pull request.
`

const INITIAL_CONTRIBUTING = `# Contributing to Plant Waterer

Thanks for helping improve this practice repository!

## Workflow

1. Create a short-lived branch from \`main\`.
2. Make focused edits and write a clear commit message.
3. Open a pull request and request a review.
4. Merge once approved, then delete your feature branch.
`

const INITIAL_INDEX_TS = `export type MoistureStatus = 'dry' | 'optimal' | 'wet'

export function checkMoisture(percent: number): MoistureStatus {
  if (percent < 30) return 'dry'
  if (percent > 75) return 'wet'
  return 'optimal'
}

export function formatReminder(plantName: string, percent: number): string {
  const status = checkMoisture(percent)
  return status === 'dry'
    ? \`\${plantName} needs water (\${percent}% moisture).\`
    : \`\${plantName} is \${status} (\${percent}% moisture).\`
}
`

const IMPROVED_CONTRIBUTING = `# Contributing to Plant Waterer

Thanks for helping improve this practice repository!

## Workflow

1. Create a short-lived branch from \`main\`.
2. Make focused edits and write a clear commit message.
3. Open a pull request and request a review.
4. Merge once approved, then delete your feature branch.

## Issue labels

- \`bug\`: unexpected behavior or broken output
- \`documentation\`: README or guide improvements
`

export function createInitialGithubState(): GithubState {
  const mainFiles: Record<string, string> = {
    'README.md': INITIAL_README,
    'CONTRIBUTING.md': INITIAL_CONTRIBUTING,
    'src/index.ts': INITIAL_INDEX_TS,
  }

  const featureFiles: Record<string, string> = {
    ...mainFiles,
    'CONTRIBUTING.md': IMPROVED_CONTRIBUTING,
  }

  const initialCommits: GithubCommit[] = [
    {
      id: 'a1b2c3d',
      branch: 'main',
      message: 'Initial commit: add README, CONTRIBUTING, and src/index.ts',
      file: 'README.md',
      timestamp: '2026-01-15T10:00:00Z',
    },
    {
      id: 'd4e5f6a',
      branch: 'docs/improve-guide',
      message: 'docs: document issue labels in CONTRIBUTING.md',
      file: 'CONTRIBUTING.md',
      timestamp: '2026-01-16T09:30:00Z',
    },
  ]

  const initialPullRequests: GithubPullRequest[] = [
    {
      number: 1,
      title: 'docs: document issue labels in CONTRIBUTING.md',
      body: 'Adds a short section explaining when to use the bug and documentation labels.',
      base: 'main',
      compare: 'docs/improve-guide',
      status: 'open',
      approved: false,
      comments: [],
      changedFile: 'CONTRIBUTING.md',
      beforeContent: INITIAL_CONTRIBUTING,
      afterContent: IMPROVED_CONTRIBUTING,
    },
  ]

  return {
    version: 1,
    activeTab: 'code',
    currentBranch: 'main',
    branches: {
      main: mainFiles,
      'docs/improve-guide': featureFiles,
    },
    currentFile: 'README.md',
    editing: false,
    draftContent: INITIAL_README,
    previewOpen: false,
    commits: initialCommits,
    issues: [],
    pullRequests: initialPullRequests,
    selectedPrNumber: 1,
    prDiffViewed: false,
    deletedBranchCount: 0,
    lastAction: null,
    revision: 0,
  }
}

function nextCommitId(commitCount: number): string {
  return `c${(commitCount + 1).toString(16).padStart(6, '0')}`
}

function findChangedFile(
  baseFiles: Record<string, string>,
  compareFiles: Record<string, string>,
  fallbackFile: string,
): { file: string; before: string; after: string } {
  const allPaths = Array.from(new Set([...Object.keys(compareFiles), ...Object.keys(baseFiles)]))
  for (const path of allPaths) {
    const before = baseFiles[path] ?? ''
    const after = compareFiles[path] ?? ''
    if (before !== after) {
      return { file: path, before, after }
    }
  }
  return {
    file: fallbackFile,
    before: baseFiles[fallbackFile] ?? '',
    after: compareFiles[fallbackFile] ?? '',
  }
}

export function applyGithubAction(state: GithubState, action: GithubAction): GithubState {
  const lastAction = { type: action.type, target: action.target }

  switch (action.type) {
    case 'open_file': {
      const branchFiles = state.branches[state.currentBranch] ?? {}
      if (!(action.path in branchFiles)) return state
      return {
        ...state,
        activeTab: 'code',
        currentFile: action.path,
        editing: false,
        previewOpen: false,
        draftContent: branchFiles[action.path],
        lastAction,
        revision: state.revision + 1,
      }
    }

    case 'switch_tab': {
      const selectedPrNumber =
        action.tab === 'pulls' && state.selectedPrNumber === null && state.pullRequests.length > 0
          ? state.pullRequests[0].number
          : state.selectedPrNumber
      return {
        ...state,
        activeTab: action.tab,
        selectedPrNumber,
        lastAction,
        revision: state.revision + 1,
      }
    }

    case 'preview_markdown': {
      return {
        ...state,
        previewOpen: action.open,
        lastAction,
        revision: state.revision + 1,
      }
    }

    case 'create_branch': {
      const name = action.name.trim()
      if (!name || name in state.branches) return state
      const sourceFiles = state.branches[state.currentBranch] ?? {}
      const clonedFiles = { ...sourceFiles }
      return {
        ...state,
        branches: {
          ...state.branches,
          [name]: clonedFiles,
        },
        currentBranch: name,
        editing: false,
        previewOpen: false,
        draftContent: clonedFiles[state.currentFile] ?? '',
        lastAction,
        revision: state.revision + 1,
      }
    }

    case 'switch_branch': {
      const targetFiles = state.branches[action.name]
      if (!targetFiles) return state
      const nextFile = state.currentFile in targetFiles ? state.currentFile : Object.keys(targetFiles)[0] ?? 'README.md'
      return {
        ...state,
        currentBranch: action.name,
        currentFile: nextFile,
        editing: false,
        previewOpen: false,
        draftContent: targetFiles[nextFile] ?? '',
        lastAction,
        revision: state.revision + 1,
      }
    }

    case 'edit_file': {
      return {
        ...state,
        editing: true,
        previewOpen: false,
        draftContent: action.content,
        lastAction,
        revision: state.revision + 1,
      }
    }

    case 'commit_changes': {
      const message = action.message.trim()
      if (!message) return state
      const branchFiles = state.branches[state.currentBranch]
      if (!branchFiles) return state

      const updatedBranchFiles = {
        ...branchFiles,
        [state.currentFile]: state.draftContent,
      }
      const newCommit: GithubCommit = {
        id: nextCommitId(state.commits.length),
        branch: state.currentBranch,
        message,
        file: state.currentFile,
        timestamp: new Date(Date.UTC(2026, 0, 17, 10, state.commits.length)).toISOString(),
      }

      return {
        ...state,
        branches: {
          ...state.branches,
          [state.currentBranch]: updatedBranchFiles,
        },
        editing: false,
        previewOpen: false,
        commits: [...state.commits, newCommit],
        lastAction,
        revision: state.revision + 1,
      }
    }

    case 'create_issue': {
      const title = action.title.trim()
      if (!title) return state
      const newIssue: GithubIssue = {
        number: state.issues.length + 1,
        title,
        body: action.body.trim(),
        labels: [...action.labels],
        status: 'open',
      }
      return {
        ...state,
        activeTab: 'issues',
        issues: [...state.issues, newIssue],
        lastAction,
        revision: state.revision + 1,
      }
    }

    case 'open_pr': {
      const title = action.title.trim()
      const baseFiles = state.branches[action.base]
      const compareFiles = state.branches[action.compare]
      if (!title || !baseFiles || !compareFiles || action.base === action.compare) return state

      const diff = findChangedFile(baseFiles, compareFiles, state.currentFile)
      const newPr: GithubPullRequest = {
        number: state.pullRequests.length + 1,
        title,
        body: action.body.trim(),
        base: action.base,
        compare: action.compare,
        status: 'open',
        approved: false,
        comments: [],
        changedFile: diff.file,
        beforeContent: diff.before,
        afterContent: diff.after,
      }

      return {
        ...state,
        activeTab: 'pulls',
        pullRequests: [...state.pullRequests, newPr],
        selectedPrNumber: newPr.number,
        prDiffViewed: false,
        lastAction,
        revision: state.revision + 1,
      }
    }

    case 'view_diff': {
      const pr = state.pullRequests.find((item) => item.number === action.prNumber)
      if (!pr) return state
      return {
        ...state,
        activeTab: 'pulls',
        selectedPrNumber: pr.number,
        prDiffViewed: true,
        lastAction,
        revision: state.revision + 1,
      }
    }

    case 'comment_pr': {
      const comment = action.comment.trim()
      if (!comment) return state
      const prExists = state.pullRequests.some((item) => item.number === action.prNumber)
      if (!prExists) return state

      return {
        ...state,
        selectedPrNumber: action.prNumber,
        pullRequests: state.pullRequests.map((item) =>
          item.number === action.prNumber ? { ...item, comments: [...item.comments, comment] } : item,
        ),
        lastAction,
        revision: state.revision + 1,
      }
    }

    case 'approve_pr': {
      const prExists = state.pullRequests.some((item) => item.number === action.prNumber)
      if (!prExists) return state

      return {
        ...state,
        selectedPrNumber: action.prNumber,
        pullRequests: state.pullRequests.map((item) =>
          item.number === action.prNumber ? { ...item, approved: true } : item,
        ),
        lastAction,
        revision: state.revision + 1,
      }
    }

    case 'merge_pr': {
      const pr = state.pullRequests.find((item) => item.number === action.prNumber)
      if (!pr || pr.status !== 'open') return state
      const baseFiles = state.branches[pr.base]
      if (!baseFiles) return state

      const compareFiles = state.branches[pr.compare]
      const mergedFiles: Record<string, string> = compareFiles
        ? { ...baseFiles, ...compareFiles }
        : { ...baseFiles, [pr.changedFile]: pr.afterContent }

      const mergeCommit: GithubCommit = {
        id: nextCommitId(state.commits.length),
        branch: pr.base,
        message: `Merge pull request #${pr.number} from ${pr.compare}`,
        file: pr.changedFile,
        timestamp: new Date(Date.UTC(2026, 0, 17, 10, state.commits.length)).toISOString(),
      }

      const updatedBranches = {
        ...state.branches,
        [pr.base]: mergedFiles,
      }

      const nextDraft =
        state.currentBranch === pr.base && !state.editing
          ? (mergedFiles[state.currentFile] ?? state.draftContent)
          : state.draftContent

      return {
        ...state,
        branches: updatedBranches,
        draftContent: nextDraft,
        commits: [...state.commits, mergeCommit],
        pullRequests: state.pullRequests.map((item) =>
          item.number === action.prNumber ? { ...item, status: 'merged' } : item,
        ),
        selectedPrNumber: pr.number,
        lastAction,
        revision: state.revision + 1,
      }
    }

    case 'delete_branch': {
      if (action.name === 'main' || !(action.name in state.branches)) return state
      const remainingBranches = { ...state.branches }
      delete remainingBranches[action.name]

      const switchedOut = state.currentBranch === action.name
      const nextBranch = switchedOut ? 'main' : state.currentBranch
      const nextBranchFiles = remainingBranches[nextBranch] ?? {}
      const nextFile =
        switchedOut && !(state.currentFile in nextBranchFiles)
          ? Object.keys(nextBranchFiles)[0] ?? 'README.md'
          : state.currentFile

      return {
        ...state,
        branches: remainingBranches,
        currentBranch: nextBranch,
        currentFile: nextFile,
        editing: switchedOut ? false : state.editing,
        draftContent: switchedOut ? (nextBranchFiles[nextFile] ?? '') : state.draftContent,
        deletedBranchCount: state.deletedBranchCount + 1,
        lastAction,
        revision: state.revision + 1,
      }
    }
  }
}

export function githubFields(state: GithubState): FieldMap {
  const committedContent = state.branches[state.currentBranch]?.[state.currentFile] ?? ''
  const selectedPr =
    state.selectedPrNumber !== null
      ? state.pullRequests.find((pr) => pr.number === state.selectedPrNumber)
      : undefined

  return {
    'repo.currentFile': state.currentFile,
    'repo.currentBranch': state.currentBranch,
    'repo.branchCount': Object.keys(state.branches).length,
    'repo.activeTab': state.activeTab,
    'repo.previewOpen': state.previewOpen,
    'repo.editedFile': state.draftContent !== committedContent,
    'repo.commitCount': state.commits.length,
    'repo.issueCount': state.issues.length,
    'repo.issueLabelCount': state.issues.reduce((sum, issue) => sum + issue.labels.length, 0),
    'repo.prCount': state.pullRequests.length,
    'repo.prOpenCount': state.pullRequests.filter((pr) => pr.status === 'open').length,
    'repo.prDiffViewed': state.prDiffViewed,
    'repo.prCommentCount': state.pullRequests.reduce((sum, pr) => sum + pr.comments.length, 0),
    'repo.prApproved': selectedPr ? selectedPr.approved : state.pullRequests.some((pr) => pr.approved),
    'repo.prMerged': state.pullRequests.some((pr) => pr.status === 'merged'),
    'repo.deletedBranchCount': state.deletedBranchCount,
    'repo.mainCommitCount': state.commits.filter((c) => c.branch === 'main').length,
  }
}
