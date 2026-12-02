import { PRACTICE_SIMS } from '../../simulators/practice/registry'
import type { PracticeBase } from '../../simulators/practice/types'
import type { PracticeSimulatorId } from '@sherpa/shared'
import type { CadState, GitState, GithubState, Lesson, OctaveState } from '@sherpa/shared'
import type { DeState } from '../../simulators/digital-electronics/deAdapter'

export type AnySimState = CadState | GithubState | GitState | OctaveState | DeState | PracticeBase

/** Describes what the learner actually built, read from the simulator state. */
export function completionSummary(lesson: Lesson, state: AnySimState): string {
  if (lesson.tool === 'onshape-sim' && 'features' in state) {
    const extrude = [...state.features].reverse().find((f) => f.type === 'extrude')
    if (extrude && extrude.type === 'extrude') {
      const sketch = state.features.find((f) => f.type === 'sketch' && f.id === extrude.profileId)
      if (sketch && sketch.type === 'sketch') {
        const { width, height } = sketch.rectangle
        return `Lesson complete — you built a ${width} × ${height} × ${extrude.depth} mm solid block.`
      }
    }
  }
  if (lesson.tool === 'github-sim' && 'pullRequests' in state) {
    const merged = state.pullRequests.filter((p) => p.status === 'merged').length
    if (merged > 0) return `Lesson complete — ${merged} pull request merged on ${Object.keys(state.branches).length} branch(es).`
    return `Lesson complete — ${state.commits.length} commit(s), ${state.pullRequests.length} pull request(s), ${state.issues.length} issue(s).`
  }
  if (lesson.tool === 'git-sim' && 'commits' in state && 'terminalHistory' in state) {
    return `Lesson complete — ${state.commits.length} commit(s) across ${Object.keys(state.branches).length} branch(es).`
  }
  if (lesson.tool === 'octave-sim' && 'variables' in state) {
    const varCount = Object.keys(state.variables).length
    return `Lesson complete — ${varCount} workspace variable(s) and ${state.plotCount} figure plot(s).`
  }
  if (lesson.tool === 'digital-electronics-sim' && 'testedCombinations' in state) {
    return state.mode === 'half-adder'
      ? `Lesson complete — Half-Adder verified (${state.testedCombinations.length}/4 combinations tested).`
      : `Lesson complete — ${lesson.title} (${state.gateType} gate).`
  }
  const practice = PRACTICE_SIMS[lesson.tool as PracticeSimulatorId]
  if (practice?.summarize) return practice.summarize(lesson, state as never)
  return `Lesson complete — ${lesson.title}.`
}
