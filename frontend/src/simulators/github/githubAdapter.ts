import { GITHUB_CAPABILITIES, type GhAction, type GhState } from '@sherpa/shared'
import type { SimulatorAdapter } from '../../engine/simulatorAdapter'
import { applyGithubAction, createInitialGithubState, githubFields } from './githubReducer'

export const githubAdapter: SimulatorAdapter<GhState, GhAction> = {
  id: 'github-sim',
  capabilities: GITHUB_CAPABILITIES,
  createInitialState: createInitialGithubState,
  applyAction: applyGithubAction,
  getFields: githubFields,
  getLastAction: (state) => state.lastAction,
}
