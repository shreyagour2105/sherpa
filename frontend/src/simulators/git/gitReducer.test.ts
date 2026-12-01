import {
  GIT_CAPABILITIES,
  GIT_TARGET_IDS,
  LessonSchema,
  validateLessonCompatibility,
  type GitAction,
} from '@sherpa/shared'
import { describe, expect, it } from 'vitest'
import { createLessonEngine, dispatchLessonAction } from '../../engine/lessonEngine'
import { gitAdapter } from './gitAdapter'
import { applyGitAction, createInitialGitState, gitFields, tokenizeGitCommand } from './gitReducer'

const ids = GIT_TARGET_IDS

const lessonModules = import.meta.glob<unknown>('../../../../content/lessons/git/*.json', {
  eager: true,
  import: 'default',
})

function runCmd(state: ReturnType<typeof createInitialGitState>, command: string) {
  return applyGitAction(state, { type: 'run_command', target: ids.terminalInput, command })
}

function editFile(state: ReturnType<typeof createInitialGitState>, path: string, content: string) {
  return applyGitAction(state, { type: 'edit_file', target: ids.fileEditorSave, path, content })
}

function loadGitLesson(filename: string) {
  const key = Object.keys(lessonModules).find((k) => k.endsWith(`/${filename}`))
  if (!key) throw new Error(`Missing lesson ${filename}`)
  return lessonModules[key]
}

describe('tokenizeGitCommand', () => {
  it('parses double and single quoted arguments and rejects unclosed quotes', () => {
    expect(tokenizeGitCommand('git commit -m "Initial commit"')).toEqual({
      ok: true,
      tokens: ['git', 'commit', '-m', 'Initial commit'],
    })
    expect(tokenizeGitCommand("git commit -m 'Fix bug #42'")).toEqual({
      ok: true,
      tokens: ['git', 'commit', '-m', 'Fix bug #42'],
    })
    expect(tokenizeGitCommand('git commit -m "unclosed')).toEqual({
      ok: false,
      error: 'Syntax error: unclosed quote in command.',
    })
  })
})

describe('gitReducer', () => {
  it('exposes all 17 fields declared in GIT_CAPABILITIES.fields', () => {
    const fields = gitFields(createInitialGitState())
    expect(Object.keys(fields).sort()).toEqual(Object.keys(GIT_CAPABILITIES.fields).sort())
  })

  it('supports init -> edit -> status -> add -> commit -> diff -> log', () => {
    let state = createInitialGitState()
    state = runCmd(state, 'git init')
    expect(state.initialized).toBe(true)
    expect(state.currentBranch).toBe('main')

    state = editFile(state, 'README.md', '# Hello\n')
    expect(gitFields(state)['git.workingFileCount']).toBe(1)
    expect(gitFields(state)['git.untrackedCount']).toBe(1)

    state = runCmd(state, 'git status')
    expect(state.statusChecked).toBe(true)
    expect(state.terminalHistory.at(-1)?.output).toContain('Untracked files:')

    state = runCmd(state, 'git add README.md')
    expect(gitFields(state)['git.stagedCount']).toBe(1)
    expect(gitFields(state)['git.untrackedCount']).toBe(0)

    state = runCmd(state, 'git commit -m "Initial commit"')
    expect(state.commits).toHaveLength(1)
    expect(gitFields(state)['git.stagedCount']).toBe(0)

    state = editFile(state, 'README.md', '# Hello\nUpdated line\n')
    expect(gitFields(state)['git.modifiedCount']).toBe(1)

    state = runCmd(state, 'git diff')
    expect(state.diffChecked).toBe(true)
    expect(state.terminalHistory.at(-1)?.output).toContain('+Updated line')

    state = runCmd(state, 'git log --oneline')
    expect(state.logChecked).toBe(true)
    expect(state.terminalHistory.at(-1)?.output).toContain('Initial commit')
  })

  it('supports branching, switching, fast-forward merge, and 2-parent merge', () => {
    let state = createInitialGitState()
    state = runCmd(state, 'git init')
    state = editFile(state, 'README.md', 'v1\n')
    state = runCmd(state, 'git add .')
    state = runCmd(state, 'git commit -m "c1"')

    // Create branch and switch
    state = runCmd(state, 'git switch -c feat')
    expect(state.currentBranch).toBe('feat')
    expect(gitFields(state)['git.branchCount']).toBe(2)

    state = editFile(state, 'feat.txt', 'feature\n')
    state = runCmd(state, 'git add .')
    state = runCmd(state, 'git commit -m "feat commit"')

    // Switch back to main and fast-forward merge
    state = runCmd(state, 'git switch main')
    expect(state.currentBranch).toBe('main')
    state = runCmd(state, 'git merge feat')
    expect(state.mergedCount).toBe(1)
    expect(state.terminalHistory.at(-1)?.output).toContain('Fast-forward')

    // Diverge on a second branch and create a 2-parent merge commit
    state = runCmd(state, 'git checkout -b hotfix')
    state = editFile(state, 'hotfix.txt', 'fix\n')
    state = runCmd(state, 'git add .')
    state = runCmd(state, 'git commit -m "hotfix"')

    state = runCmd(state, 'git checkout main')
    state = editFile(state, 'README.md', 'v2\n')
    state = runCmd(state, 'git add .')
    state = runCmd(state, 'git commit -m "main advance"')

    state = runCmd(state, 'git merge hotfix')
    expect(state.mergedCount).toBe(2)
    const mergeNode = state.commits.at(-1)!
    expect(mergeNode.parents).toHaveLength(2)
    expect(mergeNode.message).toContain("Merge branch 'hotfix' into main")
  })

  it('supports simulated remotes: remote add, push, fetch, and clone', () => {
    let state = createInitialGitState()
    state = runCmd(state, 'git init')
    state = editFile(state, 'README.md', 'hi')
    state = runCmd(state, 'git add .')
    state = runCmd(state, 'git commit -m "init"')

    state = runCmd(state, 'git remote add origin https://example.com/repo.git')
    expect(gitFields(state)['git.remoteConfigured']).toBe(true)

    state = runCmd(state, 'git push origin main')
    expect(state.pushedCount).toBe(1)
    expect(state.remoteBranches['origin/main']).toBe(state.commits[0].id)

    state = runCmd(state, 'git fetch')
    expect(state.fetched).toBe(true)

    // Test git clone on a fresh state
    const cloned = runCmd(createInitialGitState(), 'git clone https://example.com/demo.git')
    expect(cloned.initialized).toBe(true)
    expect(cloned.cloned).toBe(true)
    expect(cloned.commits).toHaveLength(1)
    expect(cloned.workingTree['README.md']).toBeDefined()
  })

  it('rejects unsupported and invalid commands with clear error messages', () => {
    let state = createInitialGitState()

    // Non-git command
    state = runCmd(state, 'rm -rf /')
    expect(state.lastAction?.ok).toBe(false)
    expect(state.lastAction?.message).toContain('Unsupported command "rm"')

    // Command before git init
    state = runCmd(state, 'git status')
    expect(state.lastAction?.ok).toBe(false)
    expect(state.lastAction?.message).toContain('not a git repository')

    // Unsupported git subcommand
    state = runCmd(state, 'git init')
    state = runCmd(state, 'git rebase main')
    expect(state.lastAction?.ok).toBe(false)
    expect(state.lastAction?.message).toContain("git: 'rebase' is not supported")

    // Commit with nothing staged
    state = runCmd(state, 'git commit -m "empty"')
    expect(state.lastAction?.ok).toBe(false)
    expect(state.lastAction?.message).toContain('nothing to commit')

    // Invalid file path in edit_file
    state = editFile(state, '../etc/passwd', 'nope')
    expect(state.lastAction?.ok).toBe(false)
    expect(state.lastAction?.message).toContain('Invalid file path')
  })
})

const LESSON_SCRIPTS: Record<string, GitAction[]> = {
  'git-init.json': [
    { type: 'run_command', target: ids.terminalInput, command: 'git init' },
    { type: 'edit_file', target: ids.fileEditorSave, path: 'README.md', content: '# My Project\n' },
    { type: 'run_command', target: ids.terminalInput, command: 'git status' },
  ],
  'git-status.json': [
    { type: 'run_command', target: ids.terminalInput, command: 'git init' },
    { type: 'edit_file', target: ids.fileEditorSave, path: 'README.md', content: '# Status Demo\n' },
    { type: 'run_command', target: ids.terminalInput, command: 'git add README.md' },
    { type: 'run_command', target: ids.terminalInput, command: 'git status' },
  ],
  'git-add.json': [
    { type: 'run_command', target: ids.terminalInput, command: 'git init' },
    { type: 'edit_file', target: ids.fileEditorSave, path: 'README.md', content: '# One\n' },
    { type: 'edit_file', target: ids.fileEditorNew, path: 'notes.txt', content: 'Two\n' },
    { type: 'run_command', target: ids.terminalInput, command: 'git add README.md' },
    { type: 'run_command', target: ids.terminalInput, command: 'git add .' },
  ],
  'git-commit.json': [
    { type: 'run_command', target: ids.terminalInput, command: 'git init' },
    { type: 'edit_file', target: ids.fileEditorSave, path: 'README.md', content: '# Commit Demo\n' },
    { type: 'run_command', target: ids.terminalInput, command: 'git add .' },
    { type: 'run_command', target: ids.terminalInput, command: 'git commit -m "Initial commit"' },
  ],
  'git-diff.json': [
    { type: 'run_command', target: ids.terminalInput, command: 'git init' },
    { type: 'edit_file', target: ids.fileEditorSave, path: 'README.md', content: 'line 1\n' },
    { type: 'run_command', target: ids.terminalInput, command: 'git add .' },
    { type: 'run_command', target: ids.terminalInput, command: 'git commit -m "Initial commit"' },
    { type: 'edit_file', target: ids.fileEditorSave, path: 'README.md', content: 'line 1\nline 2\n' },
    { type: 'run_command', target: ids.terminalInput, command: 'git diff' },
  ],
  'git-log.json': [
    { type: 'run_command', target: ids.terminalInput, command: 'git init' },
    { type: 'edit_file', target: ids.fileEditorSave, path: 'README.md', content: 'v1\n' },
    { type: 'run_command', target: ids.terminalInput, command: 'git add .' },
    { type: 'run_command', target: ids.terminalInput, command: 'git commit -m "Initial commit"' },
    { type: 'edit_file', target: ids.fileEditorSave, path: 'README.md', content: 'v2\n' },
    { type: 'run_command', target: ids.terminalInput, command: 'git add .' },
    { type: 'run_command', target: ids.terminalInput, command: 'git commit -m "Update docs"' },
    { type: 'run_command', target: ids.terminalInput, command: 'git log' },
  ],
  'git-branching.json': [
    { type: 'run_command', target: ids.terminalInput, command: 'git init' },
    { type: 'edit_file', target: ids.fileEditorSave, path: 'README.md', content: 'base\n' },
    { type: 'run_command', target: ids.terminalInput, command: 'git add .' },
    { type: 'run_command', target: ids.terminalInput, command: 'git commit -m "Initial commit"' },
    { type: 'run_command', target: ids.terminalInput, command: 'git switch -c feature' },
    { type: 'edit_file', target: ids.fileEditorSave, path: 'README.md', content: 'feature work\n' },
    { type: 'run_command', target: ids.terminalInput, command: 'git add .' },
    { type: 'run_command', target: ids.terminalInput, command: 'git commit -m "Add feature"' },
  ],
  'git-merging.json': [
    { type: 'run_command', target: ids.terminalInput, command: 'git init' },
    { type: 'edit_file', target: ids.fileEditorSave, path: 'README.md', content: 'base\n' },
    { type: 'run_command', target: ids.terminalInput, command: 'git add .' },
    { type: 'run_command', target: ids.terminalInput, command: 'git commit -m "Initial commit"' },
    { type: 'run_command', target: ids.terminalInput, command: 'git switch -c feature' },
    { type: 'edit_file', target: ids.fileEditorSave, path: 'feature.txt', content: 'feat\n' },
    { type: 'run_command', target: ids.terminalInput, command: 'git add .' },
    { type: 'run_command', target: ids.terminalInput, command: 'git commit -m "Feature work"' },
    { type: 'run_command', target: ids.terminalInput, command: 'git switch main' },
    { type: 'run_command', target: ids.terminalInput, command: 'git merge feature' },
  ],
  'git-remotes.json': [
    { type: 'run_command', target: ids.terminalInput, command: 'git init' },
    { type: 'edit_file', target: ids.fileEditorSave, path: 'README.md', content: 'hello\n' },
    { type: 'run_command', target: ids.terminalInput, command: 'git add .' },
    { type: 'run_command', target: ids.terminalInput, command: 'git commit -m "Initial commit"' },
    { type: 'run_command', target: ids.terminalInput, command: 'git remote add origin https://example.com/repo.git' },
    { type: 'run_command', target: ids.terminalInput, command: 'git push origin main' },
    { type: 'run_command', target: ids.terminalInput, command: 'git fetch' },
  ],
  'git-workflow-challenge.json': [
    { type: 'run_command', target: ids.terminalInput, command: 'git init' },
    { type: 'edit_file', target: ids.fileEditorSave, path: 'README.md', content: 'app\n' },
    { type: 'run_command', target: ids.terminalInput, command: 'git add .' },
    { type: 'run_command', target: ids.terminalInput, command: 'git commit -m "Initial commit"' },
    { type: 'run_command', target: ids.terminalInput, command: 'git switch -c feat/ui' },
    { type: 'edit_file', target: ids.fileEditorNew, path: 'ui.txt', content: 'button\n' },
    { type: 'run_command', target: ids.terminalInput, command: 'git add .' },
    { type: 'run_command', target: ids.terminalInput, command: 'git commit -m "Add UI"' },
    { type: 'run_command', target: ids.terminalInput, command: 'git switch main' },
    { type: 'run_command', target: ids.terminalInput, command: 'git merge feat/ui' },
    { type: 'run_command', target: ids.terminalInput, command: 'git remote add origin https://example.com/app.git' },
    { type: 'run_command', target: ids.terminalInput, command: 'git push origin main' },
  ],
}

describe('git-sim lessons end-to-end', () => {
  it.each(Object.entries(LESSON_SCRIPTS))('validates and completes %s', (filename, actions) => {
    const raw = loadGitLesson(filename)
    const parsed = LessonSchema.safeParse(raw)
    expect(parsed.success).toBe(true)
    if (!parsed.success) return

    const issues = validateLessonCompatibility(parsed.data, gitAdapter.capabilities)
    expect(issues).toEqual([])

    let engine = createLessonEngine(parsed.data, gitAdapter)
    for (const action of actions) {
      engine = dispatchLessonAction(engine, gitAdapter, action)
    }
    expect(engine.status).toBe('completed')
    expect(engine.completedStepIds).toHaveLength(parsed.data.steps.length)
  })
})
