import type { GhState, Lesson } from '@sherpa/shared'
import { latestPull } from '../../simulators/github/githubReducer'

/** Says what the learner actually did, read from the simulator state. */
export function githubSummary(lesson: Lesson, s: GhState): string {
  const pull = latestPull(s)
  const closedByYou = s.issues.filter((i) => i.state === 'closed')
  const parts: string[] = []
  if (pull?.status === 'merged') parts.push(`merged pull request #${pull.number} into main`)
  else if (pull) parts.push(`opened pull request #${pull.number}`)
  else if (s.learnerCommits.length) parts.push(`committed to ${s.learnerCommits.at(-1)!.branch}`)
  if (closedByYou.length) parts.push(`closed issue #${closedByYou.map((i) => i.number).join(', #')}`)
  if (s.releases.length) parts.push(`published ${s.releases.at(-1)!.tag}`)
  if (!parts.length && s.starred) parts.push('found your way around and starred the repository')
  return parts.length ? `Lesson complete — you ${parts.join(', ')}.` : `Lesson complete — ${lesson.title}.`
}
