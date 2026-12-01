import {
  OCTAVE_CAPABILITIES,
  OCTAVE_TARGET_IDS,
  type OctaveAction,
  type OctaveState,
  type SimulatorCapabilities,
} from '@sherpa/shared'
import type { SimulatorAdapter } from '../../engine/simulatorAdapter'
import { applyOctaveAction, createInitialOctaveState, octaveFields } from './octaveReducer'

const normalizedCapabilities: SimulatorCapabilities = {
  ...OCTAVE_CAPABILITIES,
  label: OCTAVE_CAPABILITIES.label ?? 'MATLAB & GNU Octave',
  status: OCTAVE_CAPABILITIES.status ?? 'available',
  neutralTargets: OCTAVE_CAPABILITIES.neutralTargets ?? [
    OCTAVE_TARGET_IDS.workspacePanel,
    OCTAVE_TARGET_IDS.matrixPanel,
    OCTAVE_TARGET_IDS.plotPanel,
  ],
}

export const octaveAdapter: SimulatorAdapter<OctaveState, OctaveAction> = {
  id: 'octave-sim',
  capabilities: normalizedCapabilities,
  createInitialState: createInitialOctaveState,
  applyAction: applyOctaveAction,
  getFields: octaveFields,
  getLastAction: (state) =>
    state.lastAction
      ? {
          ...state.lastAction,
          ok: state.lastError === '',
          ...(state.lastError ? { message: state.lastError } : {}),
        }
      : null,
}
