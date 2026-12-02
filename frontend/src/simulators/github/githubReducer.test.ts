import {
  GITHUB_CAPABILITIES,
  GITHUB_TARGET_IDS,
  LessonSchema,
  validateLessonCompatibility,
  type GithubAction,
} from '@sherpa/shared'
import { describe, expect, it } from 'vitest'
import { createLessonEngine, dispatchLessonAction } from '../../engine/lessonEngine'
import branchesLesson from '../../../../content/lessons/github/github-branches.json'
import editCommitLesson from '../../../../content/lessons/github/github-edit-commit.json'
import exploreLesson from '../../../../content/lessons/github/github-explore-repo.json'
import firstPrLesson from '../../../../content/lessons/github/github-first-pr.json'
import issuesLesson from '../../../../content/lessons/github/github-issues.json'
import markdownLesson from '../../../../content/lessons/github/github-markdown-docs.json'
import mergePrLesson from '../../../../content/lessons/github/github-merge-pr.json'
import reviewPrLesson from '../../../../content/lessons/github/github-review-pr.json'
import { githubAdapter } from './githubAdapter'
import { applyGithubAction, createInitialGithubState, githubFields } from './githubReducer'

const ids = GITHUB_TARGET_IDS

const ALL_LESSONS: { name: string; json: unknown; actions: GithubAction[] }[] = [
  {
    name: 'github-explore-repo',
    json: exploreLesson,
    actions: [
      { type: 'open_file', target: ids.fileTreeGuide, path: 'CONTRIBUTING.md' },
      { type: 'open_file', target: ids.fileTreeSrc, path: 'src/index.ts' },
      { type: 'switch_tab', target: ids.tabIssues, tab: 'issues' },
      { type: 'switch_tab', target: ids.tabCode, tab: 'code' },
    ],
  },
  {
    name: 'github-markdown-docs',
    json: markdownLesson,
    actions: [
      { type: 'open_file', target: ids.fileTreeGuide, path: 'CONTRIBUTING.md' },
      { type: 'preview_markdown', target: ids.editorPreviewTab, open: true },
      { type: 'edit_file', target: ids.editorToggle, content: '# Updated\n\nNew docs.' },
      { type: 'preview_markdown', target: ids.editorPreviewTab, open: true },
    ],
  },
  {
    name: 'github-branches',
    json: branchesLesson,
    actions: [
      { type: 'create_branch', target: ids.branchCreate, name: 'feat/moisture-tip' },
      { type: 'switch_branch', target: ids.branchSelector, name: 'main' },
      { type: 'open_file', target: ids.fileTreeSrc, path: 'src/index.ts' },
      { type: 'switch_branch', target: ids.branchSelector, name: 'feat/moisture-tip' },
    ],
  },
  {
    name: 'github-edit-commit',
    json: editCommitLesson,
    actions: [
      { type: 'create_branch', target: ids.branchCreate, name: 'fix/dry-threshold' },
      { type: 'open_file', target: ids.fileTreeSrc, path: 'src/index.ts' },
      { type: 'edit_file', target: ids.editorTextarea, content: 'export const THRESHOLD = 35' },
      { type: 'commit_changes', target: ids.commitSubmit, message: 'fix: adjust dry threshold' },
    ],
  },
  {
    name: 'github-first-pr',
    json: firstPrLesson,
    actions: [
      { type: 'create_branch', target: ids.branchCreate, name: 'docs/add-watering-tip' },
      { type: 'edit_file', target: ids.editorTextarea, content: '# Plant Waterer\n\nCheck soil weekly.' },
      { type: 'commit_changes', target: ids.commitSubmit, message: 'docs: add watering tip' },
      { type: 'switch_tab', target: ids.tabPulls, tab: 'pulls' },
      {
        type: 'open_pr',
        target: ids.prSubmit,
        base: 'main',
        compare: 'docs/add-watering-tip',
        title: 'docs: add watering tip',
        body: 'Adds weekly reminder note.',
      },
    ],
  },
  {
    name: 'github-review-pr',
    json: reviewPrLesson,
    actions: [
      { type: 'switch_tab', target: ids.tabPulls, tab: 'pulls' },
      { type: 'view_diff', target: ids.prFilesTab, prNumber: 1 },
      { type: 'comment_pr', target: ids.prCommentSubmit, prNumber: 1, comment: 'Clear label descriptions!' },
      { type: 'approve_pr', target: ids.prApprove, prNumber: 1 },
    ],
  },
  {
    name: 'github-issues',
    json: issuesLesson,
    actions: [
      { type: 'switch_tab', target: ids.tabIssues, tab: 'issues' },
      {
        type: 'create_issue',
        target: ids.issueSubmit,
        title: 'Handle negative moisture input',
        body: 'Negative numbers should clamp or throw.',
        labels: ['bug'],
      },
      {
        type: 'create_issue',
        target: ids.issueSubmit,
        title: 'Document supported plant types',
        body: 'Add examples to README.',
        labels: ['documentation'],
      },
      { type: 'switch_tab', target: ids.tabCode, tab: 'code' },
    ],
  },
  {
    name: 'github-merge-pr',
    json: mergePrLesson,
    actions: [
      { type: 'switch_tab', target: ids.tabPulls, tab: 'pulls' },
      { type: 'approve_pr', target: ids.prApprove, prNumber: 1 },
      { type: 'merge_pr', target: ids.prMerge, prNumber: 1 },
      { type: 'delete_branch', target: ids.prDeleteBranch, name: 'docs/improve-guide' },
    ],
  },
]

describe('githubReducer', () => {
  it('exposes all 17 fields in GITHUB_CAPABILITIES.fields', () => {
    const state = createInitialGithubState()
    const fields = githubFields(state)
    for (const key of Object.keys(GITHUB_CAPABILITIES.fields)) {
      expect(fields).toHaveProperty(key)
    }
    expect(fields['repo.currentBranch']).toBe('main')
    expect(fields['repo.currentFile']).toBe('README.md')
    expect(fields['repo.activeTab']).toBe('code')
    expect(fields['repo.mainCommitCount']).toBe(1)
  })

  it('handles all 14 GithubAction types cleanly', () => {
    let state = createInitialGithubState()

    state = applyGithubAction(state, { type: 'open_file', target: ids.fileTreeSrc, path: 'src/index.ts' })
    expect(state.currentFile).toBe('src/index.ts')

    state = applyGithubAction(state, { type: 'switch_tab', target: ids.tabIssues, tab: 'issues' })
    expect(state.activeTab).toBe('issues')

    state = applyGithubAction(state, {
      type: 'create_issue',
      target: ids.issueSubmit,
      title: 'Fix threshold',
      body: 'Details',
      labels: ['bug'],
    })
    expect(state.issues).toHaveLength(1)

    state = applyGithubAction(state, { type: 'switch_tab', target: ids.tabCode, tab: 'code' })
    state = applyGithubAction(state, { type: 'create_branch', target: ids.branchCreate, name: 'feat/test' })
    expect(state.currentBranch).toBe('feat/test')

    state = applyGithubAction(state, { type: 'switch_branch', target: ids.branchSelector, name: 'main' })
    expect(state.currentBranch).toBe('main')
    state = applyGithubAction(state, { type: 'switch_branch', target: ids.branchSelector, name: 'feat/test' })

    state = applyGithubAction(state, { type: 'open_file', target: ids.fileTreeReadme, path: 'README.md' })
    state = applyGithubAction(state, { type: 'edit_file', target: ids.editorTextarea, content: '# Edited' })
    expect(githubFields(state)['repo.editedFile']).toBe(true)

    state = applyGithubAction(state, { type: 'preview_markdown', target: ids.editorPreviewTab, open: true })
    expect(state.previewOpen).toBe(true)

    state = applyGithubAction(state, { type: 'commit_changes', target: ids.commitSubmit, message: 'docs: edit' })
    expect(githubFields(state)['repo.editedFile']).toBe(false)
    expect(state.commits.some((c) => c.branch === 'feat/test' && c.message === 'docs: edit')).toBe(true)

    state = applyGithubAction(state, {
      type: 'open_pr',
      target: ids.prSubmit,
      base: 'main',
      compare: 'feat/test',
      title: 'PR title',
      body: 'PR body',
    })
    expect(state.pullRequests).toHaveLength(2)
    expect(state.selectedPrNumber).toBe(2)

    state = applyGithubAction(state, { type: 'view_diff', target: ids.prFilesTab, prNumber: 2 })
    expect(state.prDiffViewed).toBe(true)

    state = applyGithubAction(state, { type: 'comment_pr', target: ids.prCommentSubmit, prNumber: 2, comment: 'LGTM' })
    state = applyGithubAction(state, { type: 'approve_pr', target: ids.prApprove, prNumber: 2 })
    state = applyGithubAction(state, { type: 'merge_pr', target: ids.prMerge, prNumber: 2 })
    state = applyGithubAction(state, { type: 'delete_branch', target: ids.prDeleteBranch, name: 'feat/test' })

    const finalFields = githubFields(state)
    expect(finalFields['repo.prMerged']).toBe(true)
    expect(finalFields['repo.deletedBranchCount']).toBe(1)
    expect(finalFields['repo.mainCommitCount']).toBe(2)
  })

  it('rejects invalid operations without corrupting state', () => {
    const initial = createInitialGithubState()

    // Cannot delete main
    expect(applyGithubAction(initial, { type: 'delete_branch', target: ids.prDeleteBranch, name: 'main' })).toBe(
      initial,
    )
    // Cannot create duplicate or empty branch
    expect(applyGithubAction(initial, { type: 'create_branch', target: ids.branchCreate, name: 'main' })).toBe(initial)
    expect(applyGithubAction(initial, { type: 'create_branch', target: ids.branchCreate, name: '   ' })).toBe(initial)
    // Cannot commit with empty message
    expect(applyGithubAction(initial, { type: 'commit_changes', target: ids.commitSubmit, message: '  ' })).toBe(initial)
    // Cannot open PR with identical base and compare
    expect(
      applyGithubAction(initial, {
        type: 'open_pr',
        target: ids.prSubmit,
        base: 'main',
        compare: 'main',
        title: 'Invalid',
        body: '',
      }),
    ).toBe(initial)
  })
})

describe('GitHub lessons end-to-end', () => {
  it.each(ALL_LESSONS)('validates and completes $name through lessonEngine', ({ json, actions }) => {
    const parsed = LessonSchema.safeParse(json)
    expect(parsed.success).toBe(true)
    if (!parsed.success) return

    const issues = validateLessonCompatibility(parsed.data, githubAdapter.capabilities)
    expect(issues).toEqual([])

    let engine = createLessonEngine(parsed.data, githubAdapter)
    for (const action of actions) {
      engine = dispatchLessonAction(engine, githubAdapter, action)
      expect(engine.lastValidationFailure).toBeNull()
    }

    expect(engine.status).toBe('completed')
    expect(engine.completedStepIds).toHaveLength(parsed.data.steps.length)
  })
})
