import { GH_TARGET_IDS as G, GITHUB_CAPABILITIES, type GhAction, type GhState } from '@sherpa/shared'
import { describe, expect, it } from 'vitest'
import { README_FIXED, README_TYPO, applyGithubAction, createInitialGithubState, githubFields } from './githubReducer'

const run = (actions: GhAction[], s: GhState = createInitialGithubState()) => actions.reduce(applyGithubAction, s)
const fixReadme: GhAction[] = [
  { type: 'toggle_branch_menu', target: G.branchMenu },
  { type: 'set_text', target: G.branchInput, field: 'branchName', value: 'fix-typo' },
  { type: 'create_branch', target: G.branchCreate },
  { type: 'open_file', target: G.fileReadme, path: 'README.md' },
  { type: 'start_edit', target: G.fileEdit },
]

describe('github simulator', () => {
  it('only exposes fields the capability contract declares', () => {
    const fields = githubFields(createInitialGithubState())
    expect(Object.keys(fields).sort()).toEqual(Object.keys(GITHUB_CAPABILITIES.fields).sort())
    expect(Object.keys(fields).length).toBeLessThanOrEqual(40)
  })

  it('branch → edit → commit → PR "Fixes #1" → merge closes the issue and fixes main', () => {
    let s = run(fixReadme)
    s = run([{ type: 'set_text', target: G.editor, field: 'editorDraft', value: s.text.editorDraft.replace(README_TYPO, README_FIXED) }], s)
    expect(githubFields(s)['editor.typoFixed']).toBe(true)
    s = run(
      [
        { type: 'open_commit_dialog', target: G.commitOpen },
        { type: 'set_text', target: G.commitMessage, field: 'commitMessage', value: 'Fix typo in README' },
        { type: 'commit', target: G.commitConfirm },
        { type: 'open_compare', target: G.compareBanner },
        { type: 'set_text', target: G.prBody, field: 'prBody', value: 'Fixes #1' },
        { type: 'create_pull', target: G.prCreate },
        { type: 'pr_tab', target: G.prTabFiles, tab: 'files' },
        { type: 'pr_tab', target: G.prTabChecks, tab: 'checks' },
        { type: 'merge_pull', target: G.prMerge },
        { type: 'confirm_merge', target: G.prMergeConfirm },
        { type: 'delete_branch', target: G.prDeleteBranch },
      ],
      s,
    )
    const f = githubFields(s)
    expect(f['pr.head']).toBe('fix-typo')
    expect(f['pr.status']).toBe('merged')
    expect(f['pr.closesIssueOne']).toBe(true)
    expect(f['issueOne.state']).toBe('closed')
    expect(f['readme.fixedOnMain']).toBe(true)
    expect(f['pr.branchDeleted']).toBe(true)
    expect(f['branch.current']).toBe('main')
  })

  it('refuses unsafe or impossible actions with a reason', () => {
    const s = run([
      { type: 'toggle_branch_menu', target: G.branchMenu },
      { type: 'set_text', target: G.branchInput, field: 'branchName', value: 'has space' },
      { type: 'create_branch', target: G.branchCreate },
    ])
    expect(s.lastAction).toMatchObject({ ok: false })
    expect(run([{ type: 'commit', target: G.commitConfirm }]).lastAction?.ok).toBe(false)
    expect(run([{ type: 'confirm_merge', target: G.prMergeConfirm }]).lastAction?.ok).toBe(false)
    const release = run([
      { type: 'new_release', target: G.releasesNew },
      { type: 'set_text', target: G.releaseTag, field: 'releaseTag', value: 'first' },
      { type: 'publish_release', target: G.releasePublish },
    ])
    expect(release.lastAction?.message).toMatch(/v1\.0\.0/)
  })

  it('creates a labelled, assigned issue and closes it', () => {
    const s = run([
      { type: 'navigate', target: G.tabIssues, view: 'issues' },
      { type: 'new_issue', target: G.issuesNew },
      { type: 'set_text', target: G.issueTitle, field: 'issueTitle', value: 'Add a usage example' },
      { type: 'toggle_label_menu', target: G.issueLabels },
      { type: 'toggle_label', target: G.issueLabelDocs, label: 'documentation' },
      { type: 'assign_self', target: G.issueAssignSelf },
      { type: 'submit_issue', target: G.issueSubmit },
    ])
    expect(githubFields(s)).toMatchObject({ 'issue.latestNumber': 2, 'issue.latestHasDocsLabel': true, 'issue.latestAssigned': true, 'issue.latestState': 'open' })
    expect(githubFields(run([{ type: 'close_issue', target: G.issueClose }], s))['issue.latestState']).toBe('closed')
  })
})
