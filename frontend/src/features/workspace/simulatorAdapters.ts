import type { CadAction, DeAction, GitAction, GithubAction, Lesson, OctaveAction } from '@sherpa/shared'
import type { SimulatorAdapter } from '../../engine/simulatorAdapter'
import { cadAdapter } from '../../simulators/cad/cadAdapter'
import { deAdapter } from '../../simulators/digital-electronics/deAdapter'
import { gitAdapter } from '../../simulators/git/gitAdapter'
import { githubAdapter } from '../../simulators/github/githubAdapter'
import { octaveAdapter } from '../../simulators/octave/octaveAdapter'
import type { AnySimState } from './completionSummary'

export type AnySimAction = CadAction | GithubAction | GitAction | OctaveAction | DeAction

export function adapterForTool(tool: Lesson['tool']): SimulatorAdapter<AnySimState, AnySimAction> {
  switch (tool) {
    case 'onshape-sim':
      return cadAdapter as unknown as SimulatorAdapter<AnySimState, AnySimAction>
    case 'github-sim':
      return githubAdapter as unknown as SimulatorAdapter<AnySimState, AnySimAction>
    case 'git-sim':
      return gitAdapter as unknown as SimulatorAdapter<AnySimState, AnySimAction>
    case 'octave-sim':
      return octaveAdapter as unknown as SimulatorAdapter<AnySimState, AnySimAction>
    case 'digital-electronics-sim':
      return deAdapter as unknown as SimulatorAdapter<AnySimState, AnySimAction>
    default:
      throw new Error(`No dedicated adapter for simulator "${tool}"; pass a practice adapter instead.`)
  }
}
