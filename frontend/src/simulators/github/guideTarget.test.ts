import { GH_TARGET_IDS as G, type LessonStep } from '@sherpa/shared'
import { describe, expect, it } from 'vitest'
import { applyGithubAction, createInitialGithubState } from './githubReducer'
import { githubGuideTarget } from './guideTarget'

const stepFor = (target: string) => ({ target }) as unknown as LessonStep

describe('githubGuideTarget', () => {
  it('points at the Issues tab when the issue is on another page', () => {
    expect(githubGuideTarget(stepFor(G.issuesItemOne), createInitialGithubState())?.target).toBe(G.tabIssues)
  })
  it('stays out of the way when the control is already on screen', () => {
    const onIssues = applyGithubAction(createInitialGithubState(), { type: 'navigate', target: G.tabIssues, view: 'issues' })
    expect(githubGuideTarget(stepFor(G.issuesItemOne), onIssues)).toBeNull()
    expect(githubGuideTarget(stepFor(G.repoStar), onIssues)).toBeNull()
  })
  it('sends the learner back to Code for files and to Releases for the release form', () => {
    const onIssues = applyGithubAction(createInitialGithubState(), { type: 'navigate', target: G.tabIssues, view: 'issues' })
    expect(githubGuideTarget(stepFor(G.fileReadme), onIssues)?.target).toBe(G.tabCode)
    expect(githubGuideTarget(stepFor(G.releasesNew), onIssues)?.target).toBe(G.tabReleases)
  })
})

describe('githubGuideTarget inside a page', () => {
  it('points at Conversation when the comment box or Merge is on another pull request tab', () => {
    let s = createInitialGithubState()
    for (const a of [
      { type: 'open_compare', target: G.compareBanner },
      { type: 'create_pull', target: G.prCreate },
      { type: 'pr_tab', target: G.prTabChecks, tab: 'checks' },
    ] as const) s = applyGithubAction(s, a)
    expect(githubGuideTarget(stepFor(G.prComment), s)?.target).toBe(G.prTabConversation)
    expect(githubGuideTarget(stepFor(G.prMerge), s)?.target).toBe(G.prTabConversation)
    expect(githubGuideTarget(stepFor(G.prTabFiles), s)).toBeNull()
  })
  it('points back to the file list when another file is open', () => {
    const s = applyGithubAction(createInitialGithubState(), { type: 'open_file', target: G.fileApp, path: 'src/app.js' })
    expect(githubGuideTarget(stepFor(G.fileReadme), s)?.target).toBe(G.fileClose)
  })
})
