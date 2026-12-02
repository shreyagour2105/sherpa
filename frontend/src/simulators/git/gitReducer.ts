import type { FieldMap, GitAction, GitCommitNode, GitState } from '@sherpa/shared'

export interface GitActionResult {
  type: string
  target: string
  ok: boolean
  message?: string
}

export interface GitSimState extends Omit<GitState, 'lastAction'> {
  lastAction: GitActionResult | null
}

const VALID_BRANCH_RE = /^[a-zA-Z0-9][a-zA-Z0-9._/-]{0,63}$/
const VALID_REMOTE_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,31}$/

export function createInitialGitState(): GitSimState {
  return {
    version: 1,
    initialized: false,
    workingTree: {},
    stagingArea: {},
    branches: {},
    currentBranch: 'main',
    commits: [],
    activeFile: 'README.md',
    statusChecked: false,
    diffChecked: false,
    logChecked: false,
    mergedCount: 0,
    remoteUrl: null,
    remoteBranches: {},
    cloned: false,
    fetched: false,
    pushedCount: 0,
    terminalHistory: [],
    lastAction: null,
    revision: 0,
  }
}

function deterministicHash(index: number, seed: string): string {
  let h = 0x811c9dc5 ^ index
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  const hex = (h >>> 0).toString(16).padStart(7, '0').slice(0, 7)
  return hex
}

function deterministicTimestamp(commitIndex: number): string {
  const mins = commitIndex % 60
  const hours = 10 + Math.floor(commitIndex / 60)
  return `2026-12-01T${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:00Z`
}

function getCommitById(commits: readonly GitCommitNode[], id: string | null): GitCommitNode | null {
  if (!id) return null
  return commits.find((c) => c.id === id) ?? null
}

function getHeadFiles(state: GitSimState): Record<string, string> {
  const headId = state.branches[state.currentBranch] ?? null
  const commit = getCommitById(state.commits, headId)
  return commit ? commit.files : {}
}

function computeFileBuckets(state: GitSimState): {
  staged: Array<{ path: string; kind: 'new file' | 'modified' }>
  modified: string[]
  untracked: string[]
} {
  const headFiles = getHeadFiles(state)
  const staged: Array<{ path: string; kind: 'new file' | 'modified' }> = []
  const modified: string[] = []
  const untracked: string[] = []

  const stagedPaths = Object.keys(state.stagingArea).sort()
  for (const path of stagedPaths) {
    if (state.stagingArea[path] !== headFiles[path]) {
      staged.push({
        path,
        kind: Object.prototype.hasOwnProperty.call(headFiles, path) ? 'modified' : 'new file',
      })
    }
  }

  const workingPaths = Object.keys(state.workingTree).sort()
  for (const path of workingPaths) {
    const inStage = Object.prototype.hasOwnProperty.call(state.stagingArea, path)
    const inHead = Object.prototype.hasOwnProperty.call(headFiles, path)
    if (!inStage && !inHead) {
      untracked.push(path)
    } else {
      const baseContent = inStage ? state.stagingArea[path] : headFiles[path]
      if (state.workingTree[path] !== baseContent) {
        modified.push(path)
      }
    }
  }

  return { staged, modified, untracked }
}

export function gitFields(state: GitSimState): FieldMap {
  const { staged, modified, untracked } = computeFileBuckets(state)
  const headId = state.branches[state.currentBranch] ?? null
  return {
    'git.initialized': state.initialized,
    'git.workingFileCount': Object.keys(state.workingTree).length,
    'git.untrackedCount': untracked.length,
    'git.modifiedCount': modified.length,
    'git.stagedCount': staged.length,
    'git.commitCount': state.commits.length,
    'git.branchCount': Object.keys(state.branches).length,
    'git.currentBranch': state.currentBranch,
    'git.headTarget': headId ?? 'unborn',
    'git.statusChecked': state.statusChecked,
    'git.diffChecked': state.diffChecked,
    'git.logChecked': state.logChecked,
    'git.mergedCount': state.mergedCount,
    'git.remoteConfigured': state.remoteUrl !== null,
    'git.cloned': state.cloned,
    'git.fetched': state.fetched,
    'git.pushedCount': state.pushedCount,
  }
}

export function tokenizeGitCommand(raw: string): { ok: true; tokens: string[] } | { ok: false; error: string } {
  const tokens: string[] = []
  let current = ''
  let quote: '"' | "'" | null = null
  let hasToken = false

  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i]
    if (quote) {
      if (ch === '\\' && quote === '"' && i + 1 < raw.length) {
        current += raw[i + 1]
        i++
      } else if (ch === quote) {
        quote = null
      } else {
        current += ch
      }
      hasToken = true
      continue
    }

    if (ch === '"' || ch === "'") {
      quote = ch
      hasToken = true
      continue
    }

    if (/\s/.test(ch)) {
      if (hasToken) {
        tokens.push(current)
        current = ''
        hasToken = false
      }
      continue
    }

    current += ch
    hasToken = true
  }

  if (quote !== null) {
    return { ok: false, error: 'Syntax error: unclosed quote in command.' }
  }
  if (hasToken) {
    tokens.push(current)
  }
  return { ok: true, tokens }
}

function isAncestor(commits: readonly GitCommitNode[], ancestorId: string, descendantId: string): boolean {
  if (ancestorId === descendantId) return true
  const visited = new Set<string>()
  const queue = [descendantId]
  while (queue.length > 0) {
    const id = queue.shift()!
    if (id === ancestorId) return true
    if (visited.has(id)) continue
    visited.add(id)
    const node = getCommitById(commits, id)
    if (node) {
      for (const p of node.parents) queue.push(p)
    }
  }
  return false
}

function formatLineDiff(path: string, oldText: string | undefined, newText: string): string {
  const oldLines = oldText !== undefined ? oldText.split('\n') : []
  const newLines = newText.split('\n')
  const header = [
    `diff --git a/${path} b/${path}`,
    `--- ${oldText !== undefined ? `a/${path}` : '/dev/null'}`,
    `+++ b/${path}`,
  ]
  const body: string[] = []
  const maxLen = Math.max(oldLines.length, newLines.length)
  for (let i = 0; i < maxLen; i++) {
    const o = oldLines[i]
    const n = newLines[i]
    if (o === n) {
      if (o !== undefined) body.push(` ${o}`)
    } else {
      if (o !== undefined) body.push(`-${o}`)
      if (n !== undefined) body.push(`+${n}`)
    }
  }
  return [...header, ...body].join('\n')
}

function recordTerminal(
  state: GitSimState,
  target: string,
  command: string,
  output: string,
  ok: boolean,
  patch?: Partial<GitSimState>,
): GitSimState {
  return {
    ...state,
    ...patch,
    terminalHistory: [...state.terminalHistory, { command, output, ok }],
    lastAction: { type: 'run_command', target, ok, ...(ok ? {} : { message: output }) },
    revision: state.revision + 1,
  }
}

function sanitizePath(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed || trimmed.length > 120) return null
  if (trimmed.startsWith('/') || trimmed.includes('..') || trimmed.includes('\\')) return null
  return trimmed
}

function applyCommand(state: GitSimState, target: string, rawCommand: string): GitSimState {
  const command = rawCommand.trim()
  if (!command) {
    return recordTerminal(state, target, rawCommand, 'Please enter a git command (e.g. git status).', false)
  }

  const parsed = tokenizeGitCommand(command)
  if (!parsed.ok) {
    return recordTerminal(state, target, command, parsed.error, false)
  }

  const tokens = parsed.tokens
  if (tokens.length === 0) {
    return recordTerminal(state, target, command, 'Please enter a git command.', false)
  }

  if (tokens[0] !== 'git') {
    return recordTerminal(
      state,
      target,
      command,
      `Unsupported command "${tokens[0]}". Only deterministic git commands are supported in this simulator.`,
      false,
    )
  }

  if (tokens.length === 1) {
    return recordTerminal(
      state,
      target,
      command,
      'usage: git <command> [<args>]\nSupported: init, status, add, commit, log, diff, branch, switch, checkout, merge, remote, clone, fetch, push',
      false,
    )
  }

  const sub = tokens[1]
  const args = tokens.slice(2)

  // Commands that work before `git init`
  if (sub === 'init') {
    if (args.length > 0) {
      return recordTerminal(state, target, command, `git init: unexpected argument "${args[0]}"`, false)
    }
    if (state.initialized) {
      return recordTerminal(state, target, command, 'Reinitialized existing Git repository in .git/', true)
    }
    return recordTerminal(state, target, command, 'Initialized empty Git repository in .git/', true, {
      initialized: true,
      branches: { main: null },
      currentBranch: 'main',
    })
  }

  if (sub === 'clone') {
    if (args.length !== 1) {
      return recordTerminal(state, target, command, 'usage: git clone <repository-url>', false)
    }
    const url = args[0]
    if (!url || url.startsWith('-')) {
      return recordTerminal(state, target, command, `fatal: invalid repository url "${url}"`, false)
    }
    const initCommitId = deterministicHash(1, 'Initial commit')
    const starterFiles: Record<string, string> = {
      'README.md': '# Sherpa Practice Repo\n\nCloned from ' + url + '\n',
      'src/index.ts': 'export const appName = "sherpa-git"\n',
    }
    const initCommit: GitCommitNode = {
      id: initCommitId,
      message: 'Initial commit',
      parents: [],
      files: starterFiles,
      timestamp: deterministicTimestamp(0),
    }
    const repoName = url.split('/').pop()?.replace(/\.git$/, '') || 'repo'
    return recordTerminal(
      state,
      target,
      command,
      `Cloning into '${repoName}'...\nremote: Enumerating objects: 4, done.\nReceiving objects: 100% (4/4), done.`,
      true,
      {
        initialized: true,
        cloned: true,
        remoteUrl: url,
        workingTree: { ...starterFiles },
        stagingArea: {},
        commits: [initCommit],
        branches: { main: initCommitId },
        remoteBranches: { 'origin/main': initCommitId },
        currentBranch: 'main',
        activeFile: 'README.md',
      },
    )
  }

  if (!state.initialized) {
    return recordTerminal(
      state,
      target,
      command,
      'fatal: not a git repository (or any of the parent directories): .git\nRun "git init" or "git clone <url>" first.',
      false,
    )
  }

  switch (sub) {
    case 'status': {
      const { staged, modified, untracked } = computeFileBuckets(state)
      const lines: string[] = [`On branch ${state.currentBranch}`]
      if (!state.branches[state.currentBranch]) {
        lines.push('', 'No commits yet')
      }
      if (staged.length > 0) {
        lines.push('', 'Changes to be committed:')
        for (const s of staged) {
          lines.push(`  ${s.kind}:   ${s.path}`)
        }
      }
      if (modified.length > 0) {
        lines.push('', 'Changes not staged for commit:')
        for (const m of modified) {
          lines.push(`  modified:   ${m}`)
        }
      }
      if (untracked.length > 0) {
        lines.push('', 'Untracked files:')
        for (const u of untracked) {
          lines.push(`  ${u}`)
        }
      }
      if (staged.length === 0 && modified.length === 0 && untracked.length === 0) {
        lines.push('', 'nothing to commit, working tree clean')
      }
      return recordTerminal(state, target, command, lines.join('\n'), true, { statusChecked: true })
    }

    case 'add': {
      if (args.length === 0) {
        return recordTerminal(state, target, command, 'Nothing specified, nothing added.\nMaybe you wanted to say "git add ."?', false)
      }
      const nextStage = { ...state.stagingArea }
      if (args.length === 1 && (args[0] === '.' || args[0] === '-A' || args[0] === '--all')) {
        const allPaths = Object.keys(state.workingTree)
        if (allPaths.length === 0) {
          return recordTerminal(state, target, command, 'No files in working tree to stage.', true)
        }
        for (const p of allPaths) {
          nextStage[p] = state.workingTree[p]
        }
        return recordTerminal(state, target, command, `Staged ${allPaths.length} file(s).`, true, {
          stagingArea: nextStage,
        })
      }

      for (const fileArg of args) {
        const clean = sanitizePath(fileArg)
        if (!clean || !Object.prototype.hasOwnProperty.call(state.workingTree, clean)) {
          return recordTerminal(state, target, command, `fatal: pathspec '${fileArg}' did not match any files`, false)
        }
        nextStage[clean] = state.workingTree[clean]
      }
      return recordTerminal(state, target, command, `Staged ${args.join(', ')}.`, true, {
        stagingArea: nextStage,
      })
    }

    case 'commit': {
      const mIndex = args.indexOf('-m')
      if (mIndex === -1 || mIndex + 1 >= args.length) {
        return recordTerminal(state, target, command, 'error: please provide a commit message with -m "..."', false)
      }
      const message = args[mIndex + 1].trim()
      if (!message) {
        return recordTerminal(state, target, command, 'Aborting commit due to empty commit message.', false)
      }
      const { staged } = computeFileBuckets(state)
      if (staged.length === 0) {
        return recordTerminal(
          state,
          target,
          command,
          `On branch ${state.currentBranch}\nnothing to commit, working tree clean (stage changes with "git add" first)`,
          false,
        )
      }
      const headId = state.branches[state.currentBranch] ?? null
      const headFiles = getHeadFiles(state)
      const newFiles = { ...headFiles, ...state.stagingArea }
      const commitId = deterministicHash(state.commits.length + 1, `${message}:${staged.map((s) => s.path).join(',')}`)
      const node: GitCommitNode = {
        id: commitId,
        message,
        parents: headId ? [headId] : [],
        files: newFiles,
        timestamp: deterministicTimestamp(state.commits.length),
      }
      const isRoot = headId === null ? ' (root-commit)' : ''
      return recordTerminal(
        state,
        target,
        command,
        `[${state.currentBranch}${isRoot} ${commitId}] ${message}\n ${staged.length} file(s) changed`,
        true,
        {
          commits: [...state.commits, node],
          branches: { ...state.branches, [state.currentBranch]: commitId },
          stagingArea: {},
        },
      )
    }

    case 'log': {
      const oneline = args.includes('--oneline')
      const headId = state.branches[state.currentBranch] ?? null
      if (!headId) {
        return recordTerminal(
          state,
          target,
          command,
          `fatal: your current branch '${state.currentBranch}' does not have any commits yet`,
          false,
        )
      }
      const branchLabels = new Map<string, string[]>()
      for (const [bName, cId] of Object.entries(state.branches)) {
        if (!cId) continue
        const list = branchLabels.get(cId) ?? []
        list.push(bName === state.currentBranch ? `HEAD -> ${bName}` : bName)
        branchLabels.set(cId, list)
      }

      const entries: string[] = []
      const visited = new Set<string>()
      let cursor: string | null = headId
      while (cursor && !visited.has(cursor)) {
        visited.add(cursor)
        const c = getCommitById(state.commits, cursor)
        if (!c) break
        const refs = branchLabels.get(c.id)
        const refSuffix = refs && refs.length > 0 ? ` (${refs.join(', ')})` : ''
        if (oneline) {
          entries.push(`${c.id}${refSuffix} ${c.message}`)
        } else {
          entries.push(`commit ${c.id}${refSuffix}\nDate:   ${c.timestamp}\n\n    ${c.message}`)
        }
        cursor = c.parents[0] ?? null
      }
      return recordTerminal(state, target, command, entries.join(oneline ? '\n' : '\n\n'), true, {
        logChecked: true,
      })
    }

    case 'diff': {
      const stagedOnly = args.includes('--staged') || args.includes('--cached')
      const headFiles = getHeadFiles(state)
      const diffs: string[] = []

      if (stagedOnly) {
        for (const path of Object.keys(state.stagingArea).sort()) {
          if (state.stagingArea[path] !== headFiles[path]) {
            diffs.push(formatLineDiff(path, headFiles[path], state.stagingArea[path]))
          }
        }
      } else {
        for (const path of Object.keys(state.workingTree).sort()) {
          const inStage = Object.prototype.hasOwnProperty.call(state.stagingArea, path)
          const base = inStage ? state.stagingArea[path] : headFiles[path]
          if (base !== undefined && state.workingTree[path] !== base) {
            diffs.push(formatLineDiff(path, base, state.workingTree[path]))
          }
        }
      }

      const output = diffs.length > 0 ? diffs.join('\n\n') : '(no differences)'
      return recordTerminal(state, target, command, output, true, { diffChecked: true })
    }

    case 'branch': {
      if (args.length === 0) {
        const lines = Object.keys(state.branches)
          .sort()
          .map((b) => (b === state.currentBranch ? `* ${b}` : `  ${b}`))
        return recordTerminal(state, target, command, lines.join('\n') || '(no branches yet)', true)
      }
      if (args.length !== 1) {
        return recordTerminal(state, target, command, 'usage: git branch [<branch-name>]', false)
      }
      const name = args[0]
      if (!VALID_BRANCH_RE.test(name)) {
        return recordTerminal(state, target, command, `fatal: '${name}' is not a valid branch name`, false)
      }
      const headId = state.branches[state.currentBranch] ?? null
      if (!headId) {
        return recordTerminal(
          state,
          target,
          command,
          `fatal: not a valid object name: '${state.currentBranch}'. Make an initial commit first.`,
          false,
        )
      }
      if (Object.prototype.hasOwnProperty.call(state.branches, name)) {
        return recordTerminal(state, target, command, `fatal: a branch named '${name}' already exists`, false)
      }
      return recordTerminal(state, target, command, `Created branch '${name}' at ${headId}.`, true, {
        branches: { ...state.branches, [name]: headId },
      })
    }

    case 'switch':
    case 'checkout': {
      const createFlag = sub === 'switch' ? '-c' : '-b'
      const isCreate = args[0] === createFlag
      const name = isCreate ? args[1] : args[0]
      if (!name || (isCreate && args.length !== 2) || (!isCreate && args.length !== 1)) {
        return recordTerminal(state, target, command, `usage: git ${sub} [${createFlag}] <branch>`, false)
      }
      if (!VALID_BRANCH_RE.test(name)) {
        return recordTerminal(state, target, command, `fatal: '${name}' is not a valid branch name`, false)
      }

      if (isCreate) {
        if (Object.prototype.hasOwnProperty.call(state.branches, name)) {
          return recordTerminal(state, target, command, `fatal: a branch named '${name}' already exists`, false)
        }
        const headId = state.branches[state.currentBranch] ?? null
        return recordTerminal(state, target, command, `Switched to a new branch '${name}'`, true, {
          branches: { ...state.branches, [name]: headId },
          currentBranch: name,
        })
      }

      if (!Object.prototype.hasOwnProperty.call(state.branches, name)) {
        return recordTerminal(state, target, command, `error: pathspec '${name}' did not match any branch known to git`, false)
      }
      if (name === state.currentBranch) {
        return recordTerminal(state, target, command, `Already on '${name}'`, true)
      }
      const targetCommit = getCommitById(state.commits, state.branches[name] ?? null)
      const { untracked } = computeFileBuckets(state)
      const preservedUntracked: Record<string, string> = {}
      for (const u of untracked) preservedUntracked[u] = state.workingTree[u]
      const nextWorking = { ...(targetCommit ? targetCommit.files : {}), ...preservedUntracked }
      return recordTerminal(state, target, command, `Switched to branch '${name}'`, true, {
        currentBranch: name,
        workingTree: nextWorking,
        stagingArea: {},
      })
    }

    case 'merge': {
      if (args.length !== 1) {
        return recordTerminal(state, target, command, 'usage: git merge <branch>', false)
      }
      const sourceBranch = args[0]
      if (!Object.prototype.hasOwnProperty.call(state.branches, sourceBranch)) {
        return recordTerminal(state, target, command, `merge: ${sourceBranch} - not something we can merge`, false)
      }
      if (sourceBranch === state.currentBranch) {
        return recordTerminal(state, target, command, 'Already up to date.', true)
      }
      const sourceId = state.branches[sourceBranch] ?? null
      const targetId = state.branches[state.currentBranch] ?? null
      if (!sourceId || sourceId === targetId) {
        return recordTerminal(state, target, command, 'Already up to date.', true)
      }
      const sourceCommit = getCommitById(state.commits, sourceId)!
      if (targetId === null || isAncestor(state.commits, targetId, sourceId)) {
        return recordTerminal(
          state,
          target,
          command,
          `Updating ${targetId ?? '0000000'}..${sourceId}\nFast-forward`,
          true,
          {
            branches: { ...state.branches, [state.currentBranch]: sourceId },
            workingTree: { ...sourceCommit.files },
            stagingArea: {},
            mergedCount: state.mergedCount + 1,
          },
        )
      }
      if (isAncestor(state.commits, sourceId, targetId)) {
        return recordTerminal(state, target, command, 'Already up to date.', true)
      }

      const targetCommit = getCommitById(state.commits, targetId)!
      const mergedFiles = { ...targetCommit.files, ...sourceCommit.files }
      const message = `Merge branch '${sourceBranch}' into ${state.currentBranch}`
      const mergeId = deterministicHash(state.commits.length + 1, `${message}:${targetId}:${sourceId}`)
      const mergeCommit: GitCommitNode = {
        id: mergeId,
        message,
        parents: [targetId, sourceId],
        files: mergedFiles,
        timestamp: deterministicTimestamp(state.commits.length),
      }
      return recordTerminal(
        state,
        target,
        command,
        `Merge made by the 'ort' strategy.`,
        true,
        {
          commits: [...state.commits, mergeCommit],
          branches: { ...state.branches, [state.currentBranch]: mergeId },
          workingTree: mergedFiles,
          stagingArea: {},
          mergedCount: state.mergedCount + 1,
        },
      )
    }

    case 'remote': {
      if (args.length === 0 || (args.length === 1 && args[0] === '-v')) {
        if (!state.remoteUrl) {
          return recordTerminal(state, target, command, '(no remotes configured)', true)
        }
        const out =
          args[0] === '-v'
            ? `origin\t${state.remoteUrl} (fetch)\norigin\t${state.remoteUrl} (push)`
            : 'origin'
        return recordTerminal(state, target, command, out, true)
      }
      if (args[0] === 'add' && args.length === 3) {
        const [, remoteName, url] = args
        if (!VALID_REMOTE_RE.test(remoteName)) {
          return recordTerminal(state, target, command, `fatal: '${remoteName}' is not a valid remote name`, false)
        }
        if (state.remoteUrl !== null) {
          return recordTerminal(state, target, command, `error: remote ${remoteName} already exists.`, false)
        }
        if (!url || url.startsWith('-')) {
          return recordTerminal(state, target, command, `fatal: invalid remote url "${url}"`, false)
        }
        return recordTerminal(state, target, command, `Added remote '${remoteName}' -> ${url}`, true, {
          remoteUrl: url,
        })
      }
      return recordTerminal(state, target, command, 'usage: git remote [-v] | git remote add origin <url>', false)
    }

    case 'fetch': {
      if (!state.remoteUrl) {
        return recordTerminal(
          state,
          target,
          command,
          'fatal: No remote repository specified. Add one with "git remote add origin <url>".',
          false,
        )
      }
      const nextRemoteBranches = { ...state.remoteBranches }
      if (Object.keys(nextRemoteBranches).length === 0 && state.branches[state.currentBranch]) {
        nextRemoteBranches[`origin/${state.currentBranch}`] = state.branches[state.currentBranch]
      }
      return recordTerminal(
        state,
        target,
        command,
        `From ${state.remoteUrl}\n * [up to date]      ${state.currentBranch} -> origin/${state.currentBranch}`,
        true,
        {
          fetched: true,
          remoteBranches: nextRemoteBranches,
        },
      )
    }

    case 'push': {
      if (!state.remoteUrl) {
        return recordTerminal(
          state,
          target,
          command,
          'fatal: No configured push destination. Add one with "git remote add origin <url>".',
          false,
        )
      }
      const filteredArgs = args.filter((a) => a !== '-u' && a !== '--set-upstream')
      let branch = state.currentBranch
      if (filteredArgs.length === 2) {
        if (filteredArgs[0] !== 'origin') {
          return recordTerminal(state, target, command, `fatal: '${filteredArgs[0]}' does not appear to be a git repository`, false)
        }
        branch = filteredArgs[1]
      } else if (filteredArgs.length !== 0) {
        return recordTerminal(state, target, command, 'usage: git push [origin <branch>]', false)
      }
      const commitId = state.branches[branch] ?? null
      if (!commitId) {
        return recordTerminal(state, target, command, `error: src refspec ${branch} does not match any`, false)
      }
      const remoteKey = `origin/${branch}`
      const prevRemoteId = state.remoteBranches[remoteKey] ?? null
      const summary = prevRemoteId
        ? `   ${prevRemoteId}..${commitId}  ${branch} -> ${branch}`
        : ` * [new branch]      ${branch} -> ${branch}`
      return recordTerminal(state, target, command, `To ${state.remoteUrl}\n${summary}`, true, {
        remoteBranches: { ...state.remoteBranches, [remoteKey]: commitId },
        pushedCount: state.pushedCount + 1,
      })
    }

    default:
      return recordTerminal(
        state,
        target,
        command,
        `git: '${sub}' is not supported in this simulator. Supported: init, status, add, commit, log, diff, branch, switch, checkout, merge, remote, clone, fetch, push.`,
        false,
      )
  }
}

export function applyGitAction(state: GitSimState, action: GitAction): GitSimState {
  switch (action.type) {
    case 'run_command':
      return applyCommand(state, action.target, action.command)
    case 'edit_file': {
      const cleanPath = sanitizePath(action.path)
      if (!cleanPath) {
        return {
          ...state,
          lastAction: { type: 'edit_file', target: action.target, ok: false, message: `Invalid file path "${action.path}".` },
          revision: state.revision + 1,
        }
      }
      return {
        ...state,
        workingTree: { ...state.workingTree, [cleanPath]: action.content },
        activeFile: cleanPath,
        lastAction: { type: 'edit_file', target: action.target, ok: true, message: `Saved ${cleanPath}` },
        revision: state.revision + 1,
      }
    }
    default:
      return state
  }
}
