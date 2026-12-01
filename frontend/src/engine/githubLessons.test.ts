import { GH_TARGET_IDS as G, parseAndCheckLesson, type GhAction, type GhState, type Lesson } from '@sherpa/shared'
import { describe, expect, it } from 'vitest'
import branchCommit from '../../../content/lessons/github-branch-commit.json'
import fixIssue from '../../../content/lessons/github-fix-issue.json'
import forkRelease from '../../../content/lessons/github-fork-actions-release.json'
import issues from '../../../content/lessons/github-issues.json'
import pullRequest from '../../../content/lessons/github-pull-request.json'
import repoTour from '../../../content/lessons/github-repo-tour.json'
import { githubAdapter } from '../simulators/github/githubAdapter'
import { README_FIXED, README_TYPO } from '../simulators/github/githubReducer'
import { createLessonEngine, currentStep, dispatchLessonAction, restartCurrentStep, type LessonEngineState } from './lessonEngine'

function load(raw: unknown): Lesson {
  const checked = parseAndCheckLesson(raw)
  if (!checked.ok) throw new Error(JSON.stringify(checked.issues))
  return checked.lesson
}

function play(raw: unknown) {
  let engine: LessonEngineState<GhState> = createLessonEngine(load(raw), githubAdapter)
  const p = {
    act(...actions: GhAction[]) {
      for (const a of actions) engine = dispatchLessonAction(engine, githubAdapter, a)
      return p
    },
    restart() {
      engine = restartCurrentStep(engine)
      return p
    },
    get e() {
      return engine
    },
    step: () => currentStep(engine).id,
  }
  return p
}

const tab = (view: 'code' | 'issues' | 'pulls' | 'actions' | 'releases'): GhAction => ({
  type: 'navigate',
  target: { code: G.tabCode, issues: G.tabIssues, pulls: G.tabPulls, actions: G.tabActions, releases: G.tabReleases }[view],
  view,
})
const branch = (name: string): GhAction[] => [
  { type: 'toggle_branch_menu', target: G.branchMenu },
  { type: 'set_text', target: G.branchInput, field: 'branchName', value: name },
  { type: 'create_branch', target: G.branchCreate },
]
const fixAndCommit = (p: ReturnType<typeof play>, message = 'Fix typo in README') => {
  p.act({ type: 'open_file', target: G.fileReadme, path: 'README.md' }, { type: 'start_edit', target: G.fileEdit })
  p.act({ type: 'set_text', target: G.editor, field: 'editorDraft', value: p.e.simState.text.editorDraft.replace(README_TYPO, README_FIXED) })
  p.act(
    { type: 'open_commit_dialog', target: G.commitOpen },
    { type: 'set_text', target: G.commitMessage, field: 'commitMessage', value: message },
    { type: 'commit', target: G.commitConfirm },
  )
}

describe('GitHub Essentials lessons (engine level)', () => {
  it('repo tour', () => {
    const p = play(repoTour)
    p.act({ type: 'open_file', target: G.fileReadme, path: 'README.md' })
    expect(p.step()).toBe('view-history')
    p.act({ type: 'view_history', target: G.codeHistory })
    p.act(tab('code'), { type: 'toggle_code_menu', target: G.codeMenu }, { type: 'copy_clone_url', target: G.codeCloneCopy })
    expect(p.step()).toBe('read-open-issue')
    p.act(tab('issues'), { type: 'open_issue', target: G.issuesItemOne, number: 1 })
    p.act({ type: 'toggle_star', target: G.repoStar }, { type: 'toggle_watch', target: G.repoWatch })
    expect(p.e.status).toBe('completed')
  })

  it('branch and commit', () => {
    const p = play(branchCommit)
    p.act(...branch('fix-typo'))
    expect(p.step()).toBe('edit-readme')
    fixAndCommit(p)
    expect(p.e.status).toBe('completed')
  })

  it('pull request review and merge', () => {
    const p = play(pullRequest)
    p.act({ type: 'open_compare', target: G.compareBanner })
    p.act({ type: 'set_text', target: G.prBody, field: 'prBody', value: 'Adds a Contributing section.' }, { type: 'create_pull', target: G.prCreate })
    p.act({ type: 'pr_tab', target: G.prTabFiles, tab: 'files' }, { type: 'pr_tab', target: G.prTabChecks, tab: 'checks' })
    expect(p.step()).toBe('comment')
    p.act(
      { type: 'pr_tab', target: G.prTabConversation, tab: 'conversation' },
      { type: 'set_text', target: G.prComment, field: 'prComment', value: 'Looks good!' },
      { type: 'comment_pull', target: G.prCommentSubmit },
    )
    p.act({ type: 'merge_pull', target: G.prMerge }, { type: 'confirm_merge', target: G.prMergeConfirm }, { type: 'delete_branch', target: G.prDeleteBranch })
    expect(p.e.status).toBe('completed')
  })

  it('issues, including the forgot-the-label recovery', () => {
    const p = play(issues)
    p.act(tab('issues'), { type: 'new_issue', target: G.issuesNew })
    p.act({ type: 'set_text', target: G.issueTitle, field: 'issueTitle', value: 'Add a usage example' })
    expect(p.step()).toBe('label-assign')
    p.act(
      { type: 'toggle_label_menu', target: G.issueLabels },
      { type: 'toggle_label', target: G.issueLabelDocs, label: 'documentation' },
      { type: 'assign_self', target: G.issueAssignSelf },
    )
    expect(p.step()).toBe('submit-issue')
    p.act({ type: 'submit_issue', target: G.issueSubmit })
    p.act({ type: 'set_text', target: G.issueComment, field: 'issueComment', value: 'Added in README.' }, { type: 'close_issue', target: G.issueClose })
    expect(p.e.status).toBe('completed')
  })

  it('fix an issue end to end, and committing to main is caught', () => {
    const p = play(fixIssue)
    p.act(tab('issues'), { type: 'open_issue', target: G.issuesItemOne, number: 1 }, tab('code'))
    fixAndCommit(p)
    expect(p.e.mistakeFeedback).toMatch(/straight to main/)
    p.restart()
    // Restart returns to the state when the step began: the issue page.
    expect(p.e.simState.view).toBe('issue')
    p.act(tab('code'), ...branch('fix-readme-typo'))
    fixAndCommit(p)
    expect(p.step()).toBe('pr-closes-issue')
    p.act({ type: 'open_compare', target: G.compareBanner })
    expect(p.e.simState.compareBranch).toBe('fix-readme-typo')
    p.act({ type: 'set_text', target: G.prBody, field: 'prBody', value: 'Fixes #1' }, { type: 'create_pull', target: G.prCreate })
    p.act({ type: 'pr_tab', target: G.prTabChecks, tab: 'checks' })
    p.act({ type: 'pr_tab', target: G.prTabConversation, tab: 'conversation' }, { type: 'merge_pull', target: G.prMerge }, { type: 'confirm_merge', target: G.prMergeConfirm })
    expect(p.e.status).toBe('completed')
  })

  it('forks, actions and releases', () => {
    const p = play(forkRelease)
    p.act({ type: 'fork', target: G.repoFork })
    p.act(tab('actions'), { type: 'open_run', target: G.actionsRun, id: 2 })
    p.act(tab('releases'), { type: 'new_release', target: G.releasesNew })
    p.act({ type: 'set_text', target: G.releaseTag, field: 'releaseTag', value: 'v1.0.0' }, { type: 'publish_release', target: G.releasePublish })
    expect(p.e.status).toBe('completed')
  })
})
