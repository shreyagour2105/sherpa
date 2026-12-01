import { GH_TARGET_IDS as G, type GhState, type GhostAction, type LessonStep } from '@sherpa/shared'
import { comparableBranch } from './githubReducer'

type Area = 'code' | 'issues' | 'issue-new' | 'issue' | 'pulls' | 'pull' | 'pull-new' | 'actions' | 'releases' | 'release-new' | 'anywhere'

/** Which page a control lives on. */
function areaOf(target: string): Area {
  if (target.startsWith('gh.repo.') || target.startsWith('gh.tab.')) return 'anywhere'
  if (target === G.issuesNew || target.startsWith('gh.issues.')) return 'issues'
  if ([G.issueTitle, G.issueBody, G.issueAssignSelf, G.issueLabels, G.issueSubmit].includes(target as never) || target.startsWith('gh.issue.label-')) return 'issue-new'
  if (target === G.issueComment || target === G.issueClose) return 'issue'
  if (target === G.compareBanner) return 'code'
  if (target === G.prTitle || target === G.prBody || target === G.prCreate) return 'pull-new'
  if (target.startsWith('gh.pr.')) return 'pull'
  if (target === G.pullsItem) return 'pulls'
  if (target.startsWith('gh.actions.')) return 'actions'
  if (target === G.releasesNew) return 'releases'
  if (target.startsWith('gh.release.')) return 'release-new'
  return 'code'
}

const TAB: Record<string, string> = {
  code: G.tabCode,
  issues: G.tabIssues,
  pulls: G.tabPulls,
  actions: G.tabActions,
  releases: G.tabReleases,
}

/**
 * If the step's control isn't on the current page, point at the tab that
 * leads to it. Pages reached by a button inside a tab (new issue, new PR)
 * are left alone: the lesson's previous step already took the learner there.
 */
const CONVERSATION_CONTROLS: readonly string[] = [G.prComment, G.prCommentSubmit, G.prMerge, G.prMergeConfirm, G.prDeleteBranch]
const FILE_ROWS: readonly string[] = [G.fileReadme, G.fileApp, G.fileWorkflow, G.fileLicense]
const point = (target: string) => ({ target, action: { type: 'click' as const, target } })

export function githubGuideTarget(step: LessonStep, s: GhState): { target: string; action: GhostAction } | null {
  const area = areaOf(step.target)
  if (area === 'anywhere') return null
  // Same page, hidden behind a sub-view.
  if (s.view === 'pull' && CONVERSATION_CONTROLS.includes(step.target) && s.prTab !== 'conversation') return point(G.prTabConversation)
  if (s.view === 'code' && FILE_ROWS.includes(step.target) && s.openPath && !s.editing) return point(G.fileClose)
  const onPage =
    area === s.view ||
    (area === 'code' && (s.view === 'commits' || (step.target === G.compareBanner && s.view === 'pulls' && comparableBranch(s) !== null)))
  if (onPage) return null
  const tab = TAB[area]
  return tab ? point(tab) : null
}
