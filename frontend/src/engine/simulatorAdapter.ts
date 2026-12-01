import type { FieldMap, SimulatorCapabilities, SimulatorId } from '@sherpa/shared'

export interface ActionResult {
  type: string
  target: string
  ok: boolean
  message?: string
}

export interface SimulatorAdapter<TState, TAction extends { type: string; target: string }> {
  readonly id: SimulatorId
  readonly capabilities: SimulatorCapabilities
  createInitialState(): TState
  applyAction(state: TState, action: TAction): TState
  getFields(state: TState): FieldMap
  getLastAction(state: TState): ActionResult | null
}
