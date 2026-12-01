import type { FieldMap, GhAction, GhBranch, GhIssue, GhLabel, GhPull, GhState, GhTextField } from '@sherpa/shared'

/**
 * Deterministic GitHub-style repository state machine. Nothing here talks to
 * a network: branches, commits, pull requests, issues, runs and releases are
 * plain data, so lesson checks and the UI can never disagree.
 */

export const REPO = { owner: 'sherpa-practice', name: 'hello-sherpa', cloneUrl: 'https://example.invalid/sherpa-practice/hello-sherpa.git' }
export const LEARNER = 'you'
const BASE_STARS = 12
const BASE_FORKS = 3
const BASE_WATCHERS = 2

export const README_TYPO = 'Welcom to hello-sherpa'
export const README_FIXED = 'Welcome to hello-sherpa'

const README = `# hello-sherpa

${README_TYPO}, a tiny project for practising GitHub.

## Run it

node src/app.js
`

const README_WITH_CONTRIBUTING = `${README}
## Contributing

Open an issue first, then send a pull request from a branch.
`

const MAIN_FILES: Record<string, string> = {
  'README.md': README,
  'src/app.js': "console.log('Hello from Sherpa!')\n",
  '.github/workflows/ci.yml': 'name: CI\non: [push, pull_request]\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - run: node src/app.js\n',
  LICENSE: 'MIT License\n\nCopyright (c) 2026 Sherpa practice\n',
}

export const FILE_ORDER = ['.github/workflows/ci.yml', 'src/app.js', 'LICENSE', 'README.md'] as const

const mainCommits = [
  { id: 'a1f3c2e', message: 'Initial commit', author: 'sherpa-team', files: ['README.md', 'LICENSE'] },
  { id: 'b7d901a', message: 'Add hello app', author: 'sherpa-team', files: ['src/app.js'] },
  { id: 'c4e88f0', message: 'Add CI workflow', author: 'sherpa-team', files: ['.github/workflows/ci.yml'] },
]

const emptyText = (): Record<GhTextField, string> => ({
  branchName: '',
  editorDraft: '',
  commitMessage: '',
  prTitle: '',
  prBody: '',
  prComment: '',
  issueTitle: '',
  issueBody: '',
  issueComment: '',
  releaseTag: '',
  releaseTitle: '',
  releaseNotes: '',
})

export function createInitialGithubState(): GhState {
  return {
    version: 1,
    view: 'code',
    currentBranch: 'main',
    branches: [
      { name: 'main', files: { ...MAIN_FILES }, commits: [...mainCommits], aheadOfMain: false },
      {
        name: 'update-docs',
        files: { ...MAIN_FILES, 'README.md': README_WITH_CONTRIBUTING },
        commits: [...mainCommits, { id: 'd2a6b13', message: 'Add contributing section', author: 'maya-dev', files: ['README.md'] }],
        aheadOfMain: true,
      },
    ],
    branchMenuOpen: false,
    codeMenuOpen: false,
    cloneCopied: false,
    openPath: null,
    editing: false,
    commitDialogOpen: false,
    learnerCommits: [],
    starred: false,
    watching: false,
    forked: false,
    issues: [
      {
        number: 1,
        title: 'README says “Welcom” instead of “Welcome”',
        body: 'The first line of README.md has a typo. Small fix, good for a first contribution.',
        labels: ['documentation', 'good first issue'],
        assignee: null,
        state: 'open',
        comments: [],
        closedByPull: null,
      },
    ],
    openIssue: null,
    labelMenuOpen: false,
    newIssueLabels: [],
    newIssueAssigned: false,
    pulls: [],
    openPull: null,
    compareBranch: null,
    prTab: 'conversation',
    mergeConfirming: false,
    runs: [
      { id: 1, branch: 'main', commit: 'c4e88f0', title: 'Add CI workflow', status: 'passed' },
      { id: 2, branch: 'update-docs', commit: 'd2a6b13', title: 'Add contributing section', status: 'passed' },
    ],
    runOpen: null,
    releases: [],
    nextNumber: 2,
    text: emptyText(),
    lastAction: null,
    revision: 0,
  }
}

export const starCount = (s: GhState) => BASE_STARS + (s.starred ? 1 : 0)
export const forkCount = (s: GhState) => BASE_FORKS + (s.forked ? 1 : 0)
export const watcherCount = (s: GhState) => BASE_WATCHERS + (s.watching ? 1 : 0)

export const branchOf = (s: GhState, name: string) => s.branches.find((b) => b.name === name) ?? null
export const currentBranchOf = (s: GhState) => branchOf(s, s.currentBranch) ?? s.branches[0]
export const latestPull = (s: GhState): GhPull | null => s.pulls.at(-1) ?? null
export const pullOf = (s: GhState, n: number | null) => s.pulls.find((p) => p.number === n) ?? null
export const issueOf = (s: GhState, n: number | null) => s.issues.find((i) => i.number === n) ?? null

/** Branches with pushed work and no pull request yet: what the compare banner offers. */
export function comparableBranch(s: GhState): GhBranch | null {
  const candidates = s.branches.filter((b) => b.name !== 'main' && b.aheadOfMain && !s.pulls.some((p) => p.head === b.name))
  // Learner-created branches first (most recent push), then seeded ones.
  const learner = [...s.learnerCommits].reverse().find((c) => candidates.some((b) => b.name === c.branch))
  return (learner && branchOf(s, learner.branch)) || candidates.at(-1) || null
}

const BRANCH_NAME = /^[A-Za-z0-9][A-Za-z0-9._/-]{0,49}$/
const VERSION_TAG = /^v?\d+\.\d+\.\d+$/
const CLOSES = /\b(?:fix(?:es|ed)?|close[sd]?|resolve[sd]?)\s+#(\d+)/gi
const MAX_TEXT: Record<GhTextField, number> = {
  branchName: 50,
  editorDraft: 4000,
  commitMessage: 120,
  prTitle: 120,
  prBody: 1000,
  prComment: 500,
  issueTitle: 120,
  issueBody: 1000,
  issueComment: 500,
  releaseTag: 20,
  releaseTitle: 80,
  releaseNotes: 1000,
}

function shortId(seed: number) {
  return (0x9e3779b1 * (seed + 7)).toString(16).replace('-', '').slice(-7).padStart(7, '0')
}

export function applyGithubAction(state: GhState, action: GhAction): GhState {
  const accept = (patch: Partial<GhState>, message?: string): GhState => ({
    ...state,
    ...patch,
    lastAction: { type: action.type, target: action.target, ok: true, ...(message ? { message } : {}) },
    revision: state.revision + 1,
  })
  const reject = (message: string): GhState => ({
    ...state,
    lastAction: { type: action.type, target: action.target, ok: false, message },
    revision: state.revision + 1,
  })
  const text = (patch: Partial<Record<GhTextField, string>>) => ({ ...state.text, ...patch })
  const branch = currentBranchOf(state)

  switch (action.type) {
    case 'navigate':
      if (state.editing) return reject('You have an unsaved edit. Commit it or cancel the edit first.')
      return accept({
        view: action.view,
        branchMenuOpen: false,
        codeMenuOpen: false,
        labelMenuOpen: false,
        mergeConfirming: false,
        runOpen: action.view === 'actions' ? state.runOpen : null,
      })

    case 'toggle_star':
      return accept({ starred: !state.starred }, state.starred ? 'Unstarred.' : 'Starred — it’s saved to your stars.')
    case 'toggle_watch':
      return accept({ watching: !state.watching }, state.watching ? 'Stopped watching.' : 'Watching: you’ll be notified of activity.')
    case 'fork':
      if (state.forked) return reject('You already have a fork of this repository.')
      return accept({ forked: true }, `Forked to ${LEARNER}/${REPO.name} (simulated — nothing was created on GitHub).`)

    case 'toggle_branch_menu':
      if (state.view !== 'code' && state.view !== 'commits') return reject('Open the Code tab to switch branches.')
      if (state.editing) return reject('Finish or cancel your edit before switching branches.')
      return accept({ branchMenuOpen: !state.branchMenuOpen, codeMenuOpen: false })

    case 'switch_branch': {
      if (!branchOf(state, action.branch)) return reject(`There is no branch called ${action.branch}.`)
      const target = branchOf(state, action.branch)!
      return accept(
        {
          currentBranch: action.branch,
          branchMenuOpen: false,
          openPath: state.openPath && target.files[state.openPath] !== undefined ? state.openPath : null,
        },
        `Switched to ${action.branch}.`,
      )
    }

    case 'create_branch': {
      const name = state.text.branchName.trim()
      if (!state.branchMenuOpen) return reject('Open the branch menu first.')
      if (!name) return reject('Type a name for the new branch.')
      if (!BRANCH_NAME.test(name) || name.includes('..')) return reject('Branch names use letters, numbers, - _ . and /, without spaces.')
      if (branchOf(state, name)) return reject(`A branch called ${name} already exists.`)
      const created: GhBranch = { name, files: { ...branch.files }, commits: [...branch.commits], aheadOfMain: false }
      return accept(
        { branches: [...state.branches, created], currentBranch: name, branchMenuOpen: false, text: text({ branchName: '' }) },
        `Created branch ${name} from ${branch.name}.`,
      )
    }

    case 'view_history':
      if (state.editing) return reject('Finish or cancel your edit first.')
      return accept({ view: 'commits', branchMenuOpen: false, codeMenuOpen: false })

    case 'toggle_code_menu':
      if (state.view !== 'code' && state.view !== 'commits') return reject('The Code menu is on the Code tab.')
      return accept({ codeMenuOpen: !state.codeMenuOpen, branchMenuOpen: false })
    case 'copy_clone_url':
      if (!state.codeMenuOpen) return reject('Open the Code menu first.')
      return accept({ cloneCopied: true }, 'Clone URL copied. You’d paste it after git clone in a terminal.')

    case 'open_file':
      if (branch.files[action.path] === undefined) return reject('That file doesn’t exist on this branch.')
      if (state.editing) return reject('Finish or cancel your edit first.')
      return accept({ view: 'code', openPath: action.path, branchMenuOpen: false, codeMenuOpen: false })
    case 'close_file':
      if (state.editing) return reject('Commit or cancel your edit first.')
      return accept({ openPath: null })

    case 'start_edit': {
      if (!state.openPath) return reject('Open a file before editing it.')
      return accept({ editing: true, text: text({ editorDraft: branch.files[state.openPath] ?? '' }) }, `Editing ${state.openPath} on ${branch.name}.`)
    }
    case 'cancel_edit':
      if (!state.editing) return reject('There is no edit to cancel.')
      return accept({ editing: false, commitDialogOpen: false, text: text({ editorDraft: '', commitMessage: '' }) }, 'Edit discarded.')

    case 'set_text': {
      if (action.field === 'editorDraft' && !state.editing) return reject('Click the pencil to edit the file first.')
      return accept({ text: text({ [action.field]: action.value.slice(0, MAX_TEXT[action.field]) }) })
    }

    case 'open_commit_dialog': {
      if (!state.editing || !state.openPath) return reject('Edit a file before committing.')
      if (state.text.editorDraft === branch.files[state.openPath]) return reject('Nothing has changed yet. Edit the file first.')
      return accept({ commitDialogOpen: true })
    }
    case 'cancel_commit':
      return accept({ commitDialogOpen: false })

    case 'commit': {
      if (!state.commitDialogOpen || !state.openPath) return reject('Open the commit dialog first.')
      const path = state.openPath
      const message = state.text.commitMessage.trim() || `Update ${path}`
      const id = shortId(state.revision + state.learnerCommits.length)
      const updated: GhBranch = {
        ...branch,
        files: { ...branch.files, [path]: state.text.editorDraft },
        commits: [...branch.commits, { id, message, author: LEARNER, files: [path] }],
        aheadOfMain: branch.name !== 'main',
      }
      const runId = (state.runs.at(-1)?.id ?? 0) + 1
      return accept(
        {
          branches: state.branches.map((b) => (b.name === branch.name ? updated : b)),
          editing: false,
          commitDialogOpen: false,
          learnerCommits: [...state.learnerCommits, { branch: branch.name, message }],
          runs: [...state.runs, { id: runId, branch: branch.name, commit: id, title: message, status: 'passed' }],
          text: text({ editorDraft: '', commitMessage: '' }),
        },
        `Committed “${message}” to ${branch.name}. CI ran and passed.`,
      )
    }

    case 'open_compare': {
      const head = comparableBranch(state)
      if (!head) return reject('No branch has new commits to compare yet.')
      const lastMsg = head.commits.at(-1)?.message ?? ''
      return accept({
        view: 'pull-new',
        compareBranch: head.name,
        text: text({ prTitle: state.text.prTitle || lastMsg, prBody: state.text.prBody }),
      })
    }

    case 'create_pull': {
      if (state.view !== 'pull-new' || !state.compareBranch) return reject('Start from the Compare & pull request banner.')
      const title = state.text.prTitle.trim()
      if (title.length < 3) return reject('Give the pull request a short title.')
      const body = state.text.prBody.trim()
      const openIssues = new Set(state.issues.filter((i) => i.state === 'open').map((i) => i.number))
      const closes = [...body.matchAll(CLOSES), ...title.matchAll(CLOSES)].map((m) => Number(m[1])).filter((n) => openIssues.has(n))
      const number = state.nextNumber
      const pull: GhPull = {
        number,
        title,
        body,
        head: state.compareBranch,
        base: 'main',
        status: 'open',
        comments: [],
        branchDeleted: false,
        closes: [...new Set(closes)],
        viewedChecks: false,
        viewedFiles: false,
      }
      return accept(
        {
          pulls: [...state.pulls, pull],
          nextNumber: number + 1,
          openPull: number,
          view: 'pull',
          prTab: 'conversation',
          compareBranch: null,
          text: text({ prTitle: '', prBody: '' }),
        },
        `Opened pull request #${number}.${pull.closes.length ? ` Merging it will close #${pull.closes.join(', #')}.` : ''}`,
      )
    }

    case 'open_pull':
      if (!pullOf(state, action.number)) return reject('That pull request doesn’t exist.')
      return accept({ view: 'pull', openPull: action.number, prTab: 'conversation', mergeConfirming: false })

    case 'pr_tab': {
      const pull = pullOf(state, state.openPull)
      if (state.view !== 'pull' || !pull) return reject('Open a pull request first.')
      const viewed = { ...pull, viewedChecks: pull.viewedChecks || action.tab === 'checks', viewedFiles: pull.viewedFiles || action.tab === 'files' }
      return accept({ prTab: action.tab, pulls: state.pulls.map((p) => (p.number === pull.number ? viewed : p)), mergeConfirming: false })
    }

    case 'comment_pull': {
      const pull = pullOf(state, state.openPull)
      if (state.view !== 'pull' || !pull) return reject('Open a pull request first.')
      const body = state.text.prComment.trim()
      if (!body) return reject('Write a comment first.')
      return accept(
        { pulls: state.pulls.map((p) => (p.number === pull.number ? { ...p, comments: [...p.comments, body] } : p)), text: text({ prComment: '' }) },
        'Comment added.',
      )
    }

    case 'merge_pull': {
      const pull = pullOf(state, state.openPull)
      if (!pull || state.view !== 'pull') return reject('Open a pull request first.')
      if (pull.status === 'merged') return reject('This pull request is already merged.')
      return accept({ mergeConfirming: true, prTab: 'conversation' })
    }

    case 'confirm_merge': {
      const pull = pullOf(state, state.openPull)
      if (!pull || !state.mergeConfirming) return reject('Click Merge pull request first.')
      const head = branchOf(state, pull.head)
      const main = branchOf(state, 'main')
      if (!head || !main) return reject('The branch for this pull request no longer exists.')
      const id = shortId(state.revision + 101)
      const mergedMain: GhBranch = {
        ...main,
        files: { ...main.files, ...head.files },
        commits: [...main.commits, { id, message: `Merge pull request #${pull.number} from ${pull.head}`, author: LEARNER, files: [] }],
      }
      const runId = (state.runs.at(-1)?.id ?? 0) + 1
      return accept(
        {
          branches: state.branches.map((b) => (b.name === 'main' ? mergedMain : b.name === head.name ? { ...b, aheadOfMain: false } : b)),
          pulls: state.pulls.map((p) => (p.number === pull.number ? { ...p, status: 'merged' } : p)),
          issues: state.issues.map((i): GhIssue => (pull.closes.includes(i.number) ? { ...i, state: 'closed', closedByPull: pull.number } : i)),
          runs: [...state.runs, { id: runId, branch: 'main', commit: id, title: `Merge pull request #${pull.number}`, status: 'passed' }],
          mergeConfirming: false,
        },
        `Merged into main.${pull.closes.length ? ` Closed #${pull.closes.join(', #')}.` : ''}`,
      )
    }

    case 'delete_branch': {
      const pull = pullOf(state, state.openPull)
      if (!pull || pull.status !== 'merged') return reject('Merge the pull request before deleting its branch.')
      if (pull.branchDeleted) return reject('The branch is already deleted.')
      return accept(
        {
          branches: state.branches.filter((b) => b.name !== pull.head),
          pulls: state.pulls.map((p) => (p.number === pull.number ? { ...p, branchDeleted: true } : p)),
          currentBranch: state.currentBranch === pull.head ? 'main' : state.currentBranch,
        },
        `Deleted branch ${pull.head}. Its commits live on in main.`,
      )
    }

    case 'new_issue':
      return accept({
        view: 'issue-new',
        newIssueLabels: [],
        newIssueAssigned: false,
        labelMenuOpen: false,
        text: text({ issueTitle: '', issueBody: '' }),
      })
    case 'toggle_label_menu':
      if (state.view !== 'issue-new') return reject('Labels are set while writing a new issue.')
      return accept({ labelMenuOpen: !state.labelMenuOpen })
    case 'toggle_label': {
      if (state.view !== 'issue-new') return reject('Labels are set while writing a new issue.')
      const has = state.newIssueLabels.includes(action.label)
      const labels: GhLabel[] = has ? state.newIssueLabels.filter((l) => l !== action.label) : [...state.newIssueLabels, action.label]
      return accept({ newIssueLabels: labels })
    }
    case 'assign_self':
      if (state.view !== 'issue-new') return reject('Assign people while writing a new issue.')
      return accept({ newIssueAssigned: !state.newIssueAssigned })
    case 'submit_issue': {
      if (state.view !== 'issue-new') return reject('Click New issue first.')
      const title = state.text.issueTitle.trim()
      if (title.length < 3) return reject('An issue needs a title that says what’s wrong.')
      const number = state.nextNumber
      const issue: GhIssue = {
        number,
        title,
        body: state.text.issueBody.trim(),
        labels: state.newIssueLabels,
        assignee: state.newIssueAssigned ? LEARNER : null,
        state: 'open',
        comments: [],
        closedByPull: null,
      }
      return accept(
        {
          issues: [...state.issues, issue],
          nextNumber: number + 1,
          openIssue: number,
          view: 'issue',
          labelMenuOpen: false,
          text: text({ issueTitle: '', issueBody: '' }),
        },
        `Opened issue #${number}.`,
      )
    }
    case 'open_issue':
      if (!issueOf(state, action.number)) return reject('That issue doesn’t exist.')
      return accept({ view: 'issue', openIssue: action.number })
    case 'close_issue': {
      const issue = issueOf(state, state.openIssue)
      if (state.view !== 'issue' || !issue) return reject('Open an issue first.')
      if (issue.state === 'closed') return reject('This issue is already closed.')
      const comment = state.text.issueComment.trim()
      return accept(
        {
          issues: state.issues.map((i) =>
            i.number === issue.number ? { ...i, state: 'closed', comments: comment ? [...i.comments, comment] : i.comments } : i,
          ),
          text: text({ issueComment: '' }),
        },
        `Closed issue #${issue.number}.`,
      )
    }

    case 'open_run':
      if (!state.runs.some((r) => r.id === action.id)) return reject('That workflow run doesn’t exist.')
      return accept({ view: 'actions', runOpen: action.id })

    case 'new_release':
      return accept({ view: 'release-new', text: text({ releaseTag: '', releaseTitle: '', releaseNotes: '' }) })
    case 'publish_release': {
      if (state.view !== 'release-new') return reject('Click Draft a new release first.')
      const tag = state.text.releaseTag.trim()
      if (!VERSION_TAG.test(tag)) return reject('Use a version tag like v1.0.0.')
      if (state.releases.some((r) => r.tag === tag)) return reject(`A release tagged ${tag} already exists.`)
      const release = { tag, title: state.text.releaseTitle.trim() || tag, notes: state.text.releaseNotes.trim() }
      return accept({ releases: [...state.releases, release], view: 'releases', text: text({ releaseTag: '', releaseTitle: '', releaseNotes: '' }) }, `Published release ${tag}.`)
    }
  }
}

const hasFix = (content: string | undefined) => Boolean(content?.includes(README_FIXED) && !content.includes(`${README_TYPO},`))

export function githubFields(s: GhState): FieldMap {
  const branch = currentBranchOf(s)
  const main = branchOf(s, 'main')
  const pull = latestPull(s)
  const learnerIssues = s.issues.filter((i) => i.number > 1)
  const latestIssue = learnerIssues.at(-1) ?? null
  const lastCommit = s.learnerCommits.at(-1) ?? null
  return {
    view: s.view,
    'branch.current': s.currentBranch,
    'branch.count': s.branches.length,
    'branch.lastCreated': s.branches.length > 2 ? (s.branches.filter((b) => b.name !== 'main' && b.name !== 'update-docs').at(-1)?.name ?? null) : null,
    'file.open': s.openPath,
    'editor.active': s.editing,
    'editor.typoFixed': s.editing && hasFix(s.text.editorDraft),
    'commitDialog.open': s.commitDialogOpen,
    'commit.count': s.learnerCommits.length,
    'lastCommit.branch': lastCommit?.branch ?? null,
    'lastCommit.hasMessage': Boolean(lastCommit && lastCommit.message.length >= 8 && !lastCommit.message.startsWith('Update ')),
    'readme.fixedOnBranch': hasFix(branch.files['README.md']),
    'readme.fixedOnMain': hasFix(main?.files['README.md']),
    'clone.copied': s.cloneCopied,
    'repo.starred': s.starred,
    'repo.watching': s.watching,
    'repo.forked': s.forked,
    'pr.count': s.pulls.length,
    'pr.status': pull?.status ?? 'none',
    'pr.tab': s.prTab,
    'pr.head': pull?.head ?? null,
    'pr.commentCount': pull?.comments.length ?? 0,
    'pr.closesIssueOne': Boolean(pull?.closes.includes(1)),
    'pr.checksViewed': Boolean(pull?.viewedChecks),
    'pr.filesViewed': Boolean(pull?.viewedFiles),
    'pr.branchDeleted': Boolean(pull?.branchDeleted),
    'issue.count': s.issues.length,
    'issue.latestNumber': latestIssue?.number ?? 0,
    'issue.latestHasDocsLabel': Boolean(latestIssue?.labels.includes('documentation')),
    'issue.latestAssigned': Boolean(latestIssue?.assignee),
    'issue.latestState': latestIssue?.state ?? 'none',
    'issue.openNumber': s.view === 'issue' ? (s.openIssue ?? 0) : 0,
    'issueDraft.hasTitle': s.view === 'issue-new' && s.text.issueTitle.trim().length >= 3,
    'issueDraft.hasDocsLabel': s.view === 'issue-new' && s.newIssueLabels.includes('documentation'),
    'issueDraft.assigned': s.view === 'issue-new' && s.newIssueAssigned,
    'issueOne.state': issueOf(s, 1)?.state ?? 'open',
    'actions.runOpen': s.view === 'actions' && s.runOpen !== null,
    'actions.runCount': s.runs.length,
    'release.count': s.releases.length,
    'release.latestTag': s.releases.at(-1)?.tag ?? null,
  }
}
