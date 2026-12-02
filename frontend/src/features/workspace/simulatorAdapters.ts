import type { PracticeAction, PracticeSimulatorId, CadAction, DeAction, GitAction, GithubAction, Lesson, OctaveAction } from '@sherpa/shared'
import type { SimulatorAdapter } from '../../engine/simulatorAdapter'
import { cadAdapter } from '../../simulators/cad/cadAdapter'
import { deAdapter } from '../../simulators/digital-electronics/deAdapter'
import { gitAdapter } from '../../simulators/git/gitAdapter'
import { githubAdapter } from '../../simulators/github/githubAdapter'
import { octaveAdapter } from '../../simulators/octave/octaveAdapter'
import { PRACTICE_SIMS } from '../../simulators/practice/registry'
import { PRACTICE_CAPABILITIES } from '@sherpa/shared'
import type { AnySimState } from './completionSummary'

export type AnySimAction = CadAction | GithubAction | GitAction | OctaveAction | DeAction | PracticeAction

export function adapterForTool(tool: Lesson['tool'], lessonId = ''): SimulatorAdapter<AnySimState, AnySimAction> {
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
      return practiceAdapter(tool as PracticeSimulatorId, lessonId)
  }
}

const practiceCache = new Map<string, SimulatorAdapter<AnySimState, AnySimAction>>()

/** Adapter over one of the lightweight per-course practice simulators (Linux, Python, C, Arduino, KiCad, Web, Security, Blender). */
function practiceAdapter(id: PracticeSimulatorId, lessonId: string): SimulatorAdapter<AnySimState, AnySimAction> {
  const cached = practiceCache.get(`${id}:${lessonId}`)
  if (cached) return cached
  const sim = PRACTICE_SIMS[id]
  if (!sim) throw new Error(`No simulator for ${id}`)
  const adapter = {
    id,
    capabilities: PRACTICE_CAPABILITIES[id],
    createInitialState: () => sim.init(lessonId),
    applyAction: sim.reduce,
    getFields: sim.fields,
    getLastAction: (s: { lastAction: unknown }) => s.lastAction,
  } as unknown as SimulatorAdapter<AnySimState, AnySimAction>
  practiceCache.set(`${id}:${lessonId}`, adapter)
  return adapter
}
