import type { GhAction, GhState, Lesson } from '@sherpa/shared'
import { githubAdapter } from '../../simulators/github/githubAdapter'
import { GithubSimulator } from '../../simulators/github/GithubSimulator'
import { githubGuideTarget } from '../../simulators/github/guideTarget'
import { githubSummary } from './githubSummary'
import { LessonPlayer } from './LessonPlayer'

export function GithubLessonPlayer({ lesson }: { lesson: Lesson }) {
  return (
    <LessonPlayer<GhState, GhAction>
      lesson={lesson}
      tool="github-sim"
      adapter={githubAdapter}
      renderSimulator={({ state, onAction, highlightedTarget }) => (
        <GithubSimulator state={state} onAction={onAction} highlightedTarget={highlightedTarget} />
      )}
      summarize={githubSummary}
      guideTarget={githubGuideTarget}
    />
  )
}
