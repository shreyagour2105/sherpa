import { GIT_T, type FieldMap, type PracticeAction } from '@sherpa/shared'
import { appendRun, err, info, newTerm, out, splitWords, type TermLine, type TermState } from '../practice/terminal'
import { done, type PracticeBase } from '../practice/types'

export type Files = Record<string, string>

export interface Commit {
  id: string
  message: string
  branch: string
  files: Files
  parents: string[]
}

export interface GitState extends PracticeBase {
  term: TermState
  files: Files
  initialized: boolean
  index: Files
  commits: Record<string, Commit>
  order: string[]
  branches: Record<string, string | null>
  head: string
  statusRuns: number
  logViewedAt: string | null
  diffViewed: boolean
  lastCreated: string | null
  lastMerged: string | null
  featureCommit: string | null
  fileOpen: string | null
  lastCommand: string | null
  lastOk: boolean
  edits: { notes: number; app: number }
}

export const PROMPT = 'learner@sherpa:~/project$ '

const NOTES = '# Project notes\n\n- Goal: greet people by name\n'
const APP = 'name = "world"\nprint(f"Hello, {name}!")\n'
const NOTE_LINES = ['- Next: ask for the name instead of hard-coding it', '- Idea: add a --shout option', '- Remember: write a test for the greeting', '- Done: first commit']
const APP_VERSIONS = [
  'name = input("Your name? ")\nprint(f"Hello, {name}!")\n',
  'name = input("Your name? ")\nprint(f"Hello, {name}! Welcome to the project.")\n',
  'name = input("Your name? ").strip()\nprint(f"Hello, {name}! Welcome to the project.")\n',
]
const IDS = ['3f9a2c1', 'b71e04d', '5c2d8e9', 'e04b7a3', '9d16f52', '2a8c3be', 'c5f1d07', '71be9a4', '8e3047c', 'f62d1b8', '4b9e6a0', 'd03c5f7']

function commitObj(id: string, message: string, branch: string, files: Files, parents: string[]): Commit {
  return { id, message, branch, files: { ...files }, parents }
}

export function initGit(lessonId: string): GitState {
  const base: GitState = {
    revision: 0,
    lastAction: null,
    term: newTerm(['Practice terminal · a simulated Git, nothing here touches your computer.', 'Type a command and press Enter. Try `help` to see what works.']),
    files: { 'notes.md': NOTES, 'app.py': APP },
    initialized: false,
    index: {},
    commits: {},
    order: [],
    branches: {},
    head: 'main',
    statusRuns: 0,
    logViewedAt: null,
    diffViewed: false,
    lastCreated: null,
    lastMerged: null,
    featureCommit: null,
    fileOpen: 'notes.md',
    lastCommand: null,
    lastOk: true,
    edits: { notes: 0, app: 0 },
  }
  if (lessonId === 'git-track-changes' || lessonId === 'git-branches') {
    const c1 = commitObj(IDS[0], 'Add project notes and greeting app', 'main', base.files, [])
    const commits: Record<string, Commit> = { [c1.id]: c1 }
    const order = [c1.id]
    let headId = c1.id
    let files = base.files
    if (lessonId === 'git-branches') {
      files = { ...files, 'notes.md': NOTES + NOTE_LINES[0] + '\n' }
      const c2 = commitObj(IDS[1], 'Plan the next step in notes', 'main', files, [c1.id])
      commits[c2.id] = c2
      order.push(c2.id)
      headId = c2.id
    }
    return {
      ...base,
      files: { ...files },
      index: { ...files },
      initialized: true,
      commits,
      order,
      branches: { main: headId },
      edits: { notes: lessonId === 'git-branches' ? 1 : 0, app: 0 },
      term: newTerm([
        'Practice terminal · a simulated Git, nothing here touches your computer.',
        lessonId === 'git-branches' ? 'This repository already has two commits on main.' : 'This repository already has one commit on main.',
      ]),
    }
  }
  return base
}

// ─── helpers ───
export const headCommit = (s: GitState): Commit | null => {
  const id = s.branches[s.head]
  return id ? s.commits[id] : null
}
const headFiles = (s: GitState): Files => headCommit(s)?.files ?? {}

function ancestors(s: GitState, id: string | null): Set<string> {
  const seen = new Set<string>()
  const stack = id ? [id] : []
  while (stack.length) {
    const c = stack.pop()!
    if (seen.has(c)) continue
    seen.add(c)
    stack.push(...s.commits[c].parents)
  }
  return seen
}

export interface FileStatus {
  path: string
  staged: 'new' | 'modified' | 'deleted' | null
  unstaged: 'modified' | null
  untracked: boolean
}

export function statusOf(s: GitState): FileStatus[] {
  const head = headFiles(s)
  const paths = [...new Set([...Object.keys(s.files), ...Object.keys(s.index), ...Object.keys(head)])].sort()
  return paths.map((path) => {
    if (!s.initialized) return { path, staged: null, unstaged: null, untracked: true }
    const inIndex = path in s.index
    const staged = inIndex && s.index[path] !== head[path] ? (path in head ? 'modified' : 'new') : !inIndex && path in head ? 'deleted' : null
    return {
      path,
      staged,
      unstaged: inIndex && path in s.files && s.files[path] !== s.index[path] ? 'modified' : null,
      untracked: !inIndex && !(path in head),
    }
  })
}

function diffLines(a: string, b: string): string[] {
  const x = a.split('\n')
  const y = b.split('\n')
  const lines: string[] = []
  const max = Math.max(x.length, y.length)
  for (let i = 0; i < max; i++) {
    if (x[i] === y[i]) {
      if (x[i] !== undefined && x[i] !== '') lines.push(` ${x[i]}`)
    } else {
      if (x[i] !== undefined && x[i] !== '') lines.push(`-${x[i]}`)
      if (y[i] !== undefined && y[i] !== '') lines.push(`+${y[i]}`)
    }
  }
  return lines
}

const SUBCOMMANDS = ['init', 'status', 'add', 'commit', 'log', 'diff', 'branch', 'switch', 'checkout', 'merge']

function editDistance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
  return d[a.length][b.length]
}

const HELP = [
  'Commands that work in this practice terminal:',
  '  git init | status | add <file>|. | commit -m "message" | commit -am "message" | commit --amend -m "message"',
  '  git log [--oneline] | diff [--staged] | branch [name] | switch [-c] <branch>',
  '  git checkout [-b] <branch> | merge <branch>',
  '  ls · cat <file> · pwd · clear · help',
]

type Result = { patch: Partial<GitState>; lines: TermLine[]; ok?: boolean; error?: string; clear?: boolean }

function runGit(s: GitState, args: string[]): Result {
  const [sub, ...rest] = args
  const notRepo: Result = {
    patch: {},
    lines: [err('fatal: not a git repository (or any of the parent directories): .git')],
    ok: false,
    error: 'This folder isn’t a Git repository yet. Run git init first.',
  }
  if (!sub) return { patch: {}, lines: HELP.map(out) }
  if (!SUBCOMMANDS.includes(sub)) {
    const near = SUBCOMMANDS.find((c) => editDistance(c, sub) <= 2)
    return {
      patch: {},
      lines: [err(`git: '${sub}' is not a git command. See 'git --help'.`), ...(near ? [info(''), info('The most similar command is'), info(`\t${near}`)] : [])],
      ok: false,
      error: `“git ${sub}” isn’t a Git command${near ? ` — did you mean git ${near}?` : '. Type help to see the ones that work here.'}`,
    }
  }
  if (sub === 'init') {
    if (s.initialized) return { patch: {}, lines: [out('Reinitialized existing Git repository in /home/learner/project/.git/')] }
    return {
      patch: { initialized: true, branches: { main: null }, head: 'main' },
      lines: [out('Initialized empty Git repository in /home/learner/project/.git/')],
    }
  }
  if (!s.initialized) return notRepo

  const status = statusOf(s)
  switch (sub) {
    case 'status': {
      const lines: TermLine[] = [out(`On branch ${s.head}`)]
      if (!headCommit(s)) lines.push(out(''), out('No commits yet'))
      const staged = status.filter((f) => f.staged)
      const unstaged = status.filter((f) => f.unstaged)
      const untracked = status.filter((f) => f.untracked)
      if (staged.length) {
        lines.push(out(''), out('Changes to be committed:'), info('  (use "git restore --staged <file>..." to unstage)'))
        staged.forEach((f) => lines.push(out(`\t${f.staged === 'new' ? 'new file' : f.staged}:   ${f.path}`)))
      }
      if (unstaged.length) {
        lines.push(out(''), out('Changes not staged for commit:'), info('  (use "git add <file>..." to update what will be committed)'))
        unstaged.forEach((f) => lines.push(out(`\tmodified:   ${f.path}`)))
      }
      if (untracked.length) {
        lines.push(out(''), out('Untracked files:'), info('  (use "git add <file>..." to include in what will be committed)'))
        untracked.forEach((f) => lines.push(out(`\t${f.path}`)))
      }
      if (!staged.length && !unstaged.length && !untracked.length) lines.push(out('nothing to commit, working tree clean'))
      else if (!staged.length) lines.push(out(''), out('no changes added to commit (use "git add")'))
      return { patch: { statusRuns: s.statusRuns + 1 }, lines }
    }
    case 'add': {
      if (!rest.length) return { patch: {}, lines: [err('Nothing specified, nothing added.'), info("hint: Maybe you wanted to say 'git add .'?")], ok: false, error: 'git add needs a file name, or . for everything.' }
      const index = { ...s.index }
      for (const p of rest) {
        if (p === '.' || p === '-A' || p === '--all') {
          Object.keys(s.files).forEach((f) => (index[f] = s.files[f]))
          continue
        }
        if (!(p in s.files)) {
          return { patch: {}, lines: [err(`fatal: pathspec '${p}' did not match any files`)], ok: false, error: `There’s no file called ${p}. Run ls to see the file names.` }
        }
        index[p] = s.files[p]
      }
      return { patch: { index }, lines: [] }
    }
    case 'commit': {
      let all = false
      let message: string | null = null
      for (let i = 0; i < rest.length; i++) {
        const a = rest[i]
        if (a === '-a' || a === '--all') all = true
        else if (a === '-m' || a === '-am' || a === '--message') {
          if (a === '-am') all = true
          message = rest[i + 1] ?? null
          i++
        } else if (a.startsWith('-m') && a.length > 2) message = a.slice(2)
      }
      if (message === null) {
        return {
          patch: {},
          lines: [err('error: this practice terminal has no text editor — add your message with -m "…"')],
          ok: false,
          error: 'Add a message with -m, for example: git commit -m "Describe the change"',
        }
      }
      if (!message.trim()) return { patch: {}, lines: [err('Aborting commit due to empty commit message.')], ok: false, error: 'The commit message can’t be empty.' }
      const index = { ...s.index }
      if (all) Object.keys(index).forEach((p) => p in s.files && (index[p] = s.files[p]))
      if (rest.includes('--amend')) {
        const prev = headCommit(s)
        if (!prev) return { patch: {}, lines: [err('fatal: You have nothing to amend.')], ok: false, error: 'There’s no commit to amend yet.' }
        const id = IDS[s.order.length % IDS.length]
        const c = commitObj(id, message.trim(), prev.branch, index, prev.parents)
        const commits = { ...s.commits, [id]: c }
        return {
          patch: {
            index,
            commits,
            order: s.order.map((o) => (o === prev.id ? id : o)),
            branches: { ...s.branches, [s.head]: id },
            featureCommit: s.featureCommit === prev.id ? id : s.featureCommit,
          },
          lines: [out(`[${s.head} ${id}] ${message.trim()}`), info(' (amended the previous commit)')],
        }
      }
      const head = headFiles(s)
      const changed = Object.keys({ ...index, ...head }).filter((p) => index[p] !== head[p])
      if (!changed.length) {
        const untracked = status.some((f) => f.untracked)
        return {
          patch: {},
          lines: [out(`On branch ${s.head}`), out(untracked ? 'nothing added to commit but untracked files present (use "git add" to track)' : 'nothing to commit, working tree clean')],
          ok: false,
          error: untracked ? 'Nothing is staged yet. Use git add first, then commit.' : 'There are no changes to commit.',
        }
      }
      const id = IDS[s.order.length % IDS.length]
      const parent = s.branches[s.head]
      const c = commitObj(id, message.trim(), s.head, index, parent ? [parent] : [])
      const created = changed.filter((p) => !(p in head)).length
      return {
        patch: {
          index,
          commits: { ...s.commits, [id]: c },
          order: [...s.order, id],
          branches: { ...s.branches, [s.head]: id },
          diffViewed: false,
          featureCommit: s.head !== 'main' ? id : s.featureCommit,
        },
        lines: [
          out(`[${s.head}${parent ? '' : ' (root-commit)'} ${id}] ${message.trim()}`),
          out(` ${changed.length} file${changed.length === 1 ? '' : 's'} changed${created ? `, ${created} file${created === 1 ? '' : 's'} created` : ''}`),
        ],
      }
    }
    case 'log': {
      const head = headCommit(s)
      if (!head) return { patch: {}, lines: [err(`fatal: your current branch '${s.head}' does not have any commits yet`)], ok: false, error: 'There are no commits yet. Make one first.' }
      const oneline = rest.includes('--oneline')
      const lines: TermLine[] = []
      let cur: Commit | undefined = head
      let first = true
      while (cur) {
        const refs = Object.entries(s.branches).filter(([, id]) => id === cur!.id).map(([b]) => (b === s.head ? `HEAD -> ${b}` : b))
        const deco = refs.length ? ` (${refs.join(', ')})` : ''
        if (oneline) lines.push(out(`${cur.id}${deco} ${cur.message}`))
        else {
          if (!first) lines.push(out(''))
          lines.push(out(`commit ${cur.id}${deco}`), out('Author: Learner <learner@example.com>'), out(''), out(`    ${cur.message}`))
        }
        first = false
        cur = cur.parents[0] ? s.commits[cur.parents[0]] : undefined
      }
      return { patch: { logViewedAt: head.id }, lines }
    }
    case 'diff': {
      const stagedMode = rest.includes('--staged') || rest.includes('--cached')
      const head = headFiles(s)
      const lines: TermLine[] = []
      for (const f of status) {
        const [a, b] = stagedMode ? [head[f.path] ?? '', f.staged ? s.index[f.path] ?? '' : null] : [s.index[f.path] ?? '', f.unstaged ? s.files[f.path] : null]
        if (b === null) continue
        lines.push(out(`diff --git a/${f.path} b/${f.path}`), out(`--- a/${f.path}`), out(`+++ b/${f.path}`))
        diffLines(a, b).forEach((l) => lines.push(l.startsWith('+') ? { kind: 'out', text: l } : l.startsWith('-') ? err(l) : info(l)))
      }
      const hasChanges = lines.length > 0
      return { patch: { diffViewed: s.diffViewed || (!stagedMode && hasChanges) }, lines: hasChanges ? lines : [info('(no differences)')] }
    }
    case 'branch': {
      if (!rest.length) {
        const names = Object.keys(s.branches).sort()
        return { patch: {}, lines: names.map((b) => out(`${b === s.head ? '* ' : '  '}${b}`)) }
      }
      const name = rest[0]
      return createBranch(s, name, false)
    }
    case 'switch':
    case 'checkout': {
      const create = rest[0] === '-c' || rest[0] === '-b' || rest[0] === '--create'
      const name = create ? rest[1] : rest[0]
      if (!name) return { patch: {}, lines: [err('fatal: missing branch name')], ok: false, error: `Name the branch, for example: git ${sub} main` }
      if (create) {
        const r = createBranch(s, name, true)
        return r
      }
      return switchTo(s, name)
    }
    case 'merge': {
      const name = rest[0]
      if (!name || !(name in s.branches)) {
        return { patch: {}, lines: [err(`merge: ${name ?? ''} - not something we can merge`)], ok: false, error: `There’s no branch called ${name ?? '(nothing)'}. Run git branch to list them.` }
      }
      if (name === s.head) return { patch: {}, lines: [out('Already up to date.')] }
      const ours = s.branches[s.head]
      const theirs = s.branches[name]
      if (!theirs) return { patch: {}, lines: [out('Already up to date.')] }
      if (ours && ancestors(s, ours).has(theirs)) return { patch: { lastMerged: name }, lines: [out('Already up to date.')] }
      if (status.some((f) => f.staged || f.unstaged)) {
        return { patch: {}, lines: [err('error: Your local changes would be overwritten by merge.'), info('Please commit your changes before you merge.')], ok: false, error: 'Commit your changes before merging.' }
      }
      if (!ours || ancestors(s, theirs).has(ours)) {
        const files = { ...s.commits[theirs].files }
        return {
          patch: { branches: { ...s.branches, [s.head]: theirs }, files, index: files, lastMerged: name },
          lines: [out(`Updating ${ours ?? '0000000'}..${theirs}`), out('Fast-forward'), out(` ${Object.keys(files).length} files in the tree`)],
        }
      }
      const files = { ...s.commits[ours].files, ...s.commits[theirs].files }
      const id = IDS[s.order.length % IDS.length]
      const c = commitObj(id, `Merge branch '${name}'`, s.head, files, [ours, theirs])
      return {
        patch: { commits: { ...s.commits, [id]: c }, order: [...s.order, id], branches: { ...s.branches, [s.head]: id }, files, index: files, lastMerged: name },
        lines: [out("Merge made by the 'ort' strategy.")],
      }
    }
    default:
      return { patch: {}, lines: [] }
  }
}

function createBranch(s: GitState, name: string, andSwitch: boolean): Result {
  if (!/^[A-Za-z0-9._/-]+$/.test(name) || name.startsWith('-')) {
    return { patch: {}, lines: [err(`fatal: '${name}' is not a valid branch name`)], ok: false, error: 'Branch names can’t contain spaces or special characters. Use dashes, like my-branch.' }
  }
  if (name in s.branches) return { patch: {}, lines: [err(`fatal: a branch named '${name}' already exists`)], ok: false, error: `${name} already exists. Use git switch ${name} to go to it.` }
  const at = s.branches[s.head]
  if (!at) return { patch: {}, lines: [err(`fatal: not a valid object name: '${s.head}'`)], ok: false, error: 'Make a first commit before creating branches.' }
  const branches = { ...s.branches, [name]: at }
  return {
    patch: { branches, lastCreated: name, ...(andSwitch ? { head: name } : {}) },
    lines: andSwitch ? [out(`Switched to a new branch '${name}'`)] : [],
  }
}

function switchTo(s: GitState, name: string): Result {
  if (!(name in s.branches)) {
    return { patch: {}, lines: [err(`fatal: invalid reference: ${name}`)], ok: false, error: `There’s no branch called ${name}. Add -c to create it.` }
  }
  if (name === s.head) return { patch: {}, lines: [out(`Already on '${name}'`)] }
  const target = s.branches[name]
  const targetFiles = target ? s.commits[target].files : {}
  const here = headFiles(s)
  const dirty = statusOf(s).filter((f) => f.staged || f.unstaged).map((f) => f.path)
  const clash = dirty.filter((p) => targetFiles[p] !== here[p])
  if (clash.length) {
    return {
      patch: {},
      lines: [err('error: Your local changes to the following files would be overwritten by checkout:'), ...clash.map((p) => err(`\t${p}`)), info('Please commit your changes or stash them before you switch branches.')],
      ok: false,
      error: 'You have uncommitted changes. Commit them first, then switch.',
    }
  }
  const files: Files = { ...targetFiles }
  const index: Files = { ...targetFiles }
  for (const p of dirty) {
    files[p] = s.files[p]
    index[p] = s.index[p]
  }
  for (const p of Object.keys(s.files)) if (!(p in s.index) && !(p in here)) files[p] = s.files[p]
  return { patch: { head: name, files, index }, lines: [out(`Switched to branch '${name}'`)] }
}

function runCommand(s: GitState, line: string): Result {
  const words = splitWords(line)
  if (words === null) return { patch: {}, lines: [err('error: a quote is not closed')], ok: false, error: 'A quote isn’t closed. Put a " at the end of your message.' }
  const [cmd, ...args] = words
  if (!cmd) return { patch: {}, lines: [] }
  switch (cmd) {
    case 'git':
      return runGit(s, args)
    case 'help':
      return { patch: {}, lines: HELP.map(out) }
    case 'clear':
      return { patch: {}, lines: [], clear: true }
    case 'pwd':
      return { patch: {}, lines: [out('/home/learner/project')] }
    case 'ls':
      return { patch: {}, lines: [out(Object.keys(s.files).sort().join('  '))] }
    case 'cat': {
      const f = args[0]
      if (!f || !(f in s.files)) return { patch: {}, lines: [err(`cat: ${f ?? ''}: No such file or directory`)], ok: false, error: 'Use a file name from ls, like notes.md.' }
      return { patch: { fileOpen: f }, lines: s.files[f].replace(/\n$/, '').split('\n').map(out) }
    }
    default:
      return { patch: {}, lines: [err(`${cmd}: command not found`)], ok: false, error: `${cmd} isn’t available here. Commands start with git — type help to see them.` }
  }
}

export function reduceGit(s: GitState, a: PracticeAction): GitState {
  switch (a.target) {
    case GIT_T.input: {
      if (a.type === 'set_text') return { ...s, term: { ...s.term, draft: (a.value ?? '').slice(0, 300) }, revision: s.revision + 1, lastAction: null }
      const line = (a.value ?? s.term.draft).trim()
      const r = runCommand(s, line)
      const normal = line.replace(/\s+/g, ' ')
      const ok = r.ok ?? true
      return done(s, a, { ...r.patch, term: appendRun(s.term, PROMPT, line, r.lines, r.clear), lastCommand: normal.slice(0, 80) || null, lastOk: ok }, ok, r.error)
    }
    case GIT_T.fileNotes:
      return done(s, a, { fileOpen: 'notes.md' })
    case GIT_T.fileApp:
      return done(s, a, { fileOpen: 'app.py' })
    case GIT_T.editNotes: {
      const line = NOTE_LINES[s.edits.notes % NOTE_LINES.length]
      const files = { ...s.files, 'notes.md': s.files['notes.md'] + line + '\n' }
      return done(s, a, { files, fileOpen: 'notes.md', edits: { ...s.edits, notes: s.edits.notes + 1 } })
    }
    case GIT_T.editApp: {
      const files = { ...s.files, 'app.py': APP_VERSIONS[s.edits.app % APP_VERSIONS.length] }
      return done(s, a, { files, fileOpen: 'app.py', edits: { ...s.edits, app: s.edits.app + 1 } })
    }
    default:
      return done(s, a, {}, false, 'That control isn’t part of this simulator.')
  }
}

export function gitFields(s: GitState): FieldMap {
  const status = statusOf(s)
  const head = headCommit(s)
  const reach = ancestors(s, s.branches[s.head] ?? null)
  const mainReach = ancestors(s, s.branches.main ?? null)
  const hf = head?.files ?? {}
  return {
    lastCommand: s.lastCommand,
    lastCommandOk: s.lastOk,
    'repo.initialized': s.initialized,
    'status.runs': s.statusRuns,
    'branch.current': s.initialized ? s.head : null,
    'branch.count': Object.keys(s.branches).length,
    'branch.lastCreated': s.lastCreated,
    'staged.count': status.filter((f) => f.staged).length,
    'modified.count': status.filter((f) => f.unstaged).length,
    'untracked.count': status.filter((f) => f.untracked).length,
    'commit.count': reach.size,
    'commit.total': s.order.length,
    'lastCommit.hasMessage': head ? head.message.trim().length >= 8 : false,
    'lastCommit.branch': head ? head.branch : null,
    'log.viewed': head !== null && s.logViewedAt === head.id,
    'diff.viewed': s.diffViewed,
    'notes.edited': s.initialized && s.files['notes.md'] !== hf['notes.md'],
    'app.edited': s.initialized && s.files['app.py'] !== hf['app.py'],
    'merge.last': s.lastMerged,
    'main.hasFeature': s.featureCommit !== null && mainReach.has(s.featureCommit),
    'file.open': s.fileOpen,
  }
}
