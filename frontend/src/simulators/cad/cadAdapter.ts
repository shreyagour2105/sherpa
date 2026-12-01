import { CAD_CAPABILITIES, type CadAction, type CadState } from '@sherpa/shared'
import type { SimulatorAdapter } from '../../engine/simulatorAdapter'
import { applyCadAction, cadFields, createInitialCadState } from './cadReducer'

export const cadAdapter: SimulatorAdapter<CadState, CadAction> = {
  id: 'onshape-sim',
  capabilities: CAD_CAPABILITIES,
  createInitialState: createInitialCadState,
  applyAction: applyCadAction,
  getFields: cadFields,
  getLastAction: (state) => state.lastAction,
}
