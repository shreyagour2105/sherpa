import {
  GIT_CAPABILITIES,
  GIT_TARGET_IDS,
  type FieldSpec,
  type GitAction,
  type GitState,
  type GhostActionType,
  type SimulatorCapabilities,
  type TargetSpec,
} from '@sherpa/shared'
import type { ActionResult, SimulatorAdapter } from '../../engine/simulatorAdapter'
import { applyGitAction, createInitialGitState, gitFields, type GitSimState } from './gitReducer'

const TARGET_GHOST_ACTIONS: Record<string, readonly GhostActionType[]> = {
  [GIT_TARGET_IDS.terminalInput]: ['type', 'click'],
  [GIT_TARGET_IDS.terminalOutput]: ['point'],
  [GIT_TARGET_IDS.fileEditorInput]: ['type', 'click'],
  [GIT_TARGET_IDS.fileEditorSave]: ['click'],
  [GIT_TARGET_IDS.fileEditorNew]: ['click'],
  [GIT_TARGET_IDS.statusPanel]: ['point', 'click'],
  [GIT_TARGET_IDS.graphPanel]: ['point', 'click'],
  [GIT_TARGET_IDS.remotePanel]: ['point', 'click'],
}

function toFieldSpec(name: string, kind: unknown): FieldSpec {
  if (kind && typeof kind === 'object' && 'type' in kind) {
    return kind as FieldSpec
  }
  switch (kind) {
    case 'boolean':
      return { type: 'boolean', description: name }
    case 'number':
      return { type: 'number', min: 0, max: 1_000_000, description: name }
    default:
      return { type: 'string', maxLength: 200, description: name }
  }
}

function normalizeGitCapabilities(): SimulatorCapabilities {
  const rawTargets = GIT_CAPABILITIES.targets as unknown as Array<{ id: string; label: string }>
  const targets: TargetSpec[] = rawTargets.map((t) => ({
    id: t.id,
    label: t.label,
    kind: 'dom',
    ghostActions: TARGET_GHOST_ACTIONS[t.id] ?? ['click'],
  }))

  const rawFields = GIT_CAPABILITIES.fields as unknown as Record<string, unknown>
  const fields: Record<string, FieldSpec> = {}
  for (const [k, v] of Object.entries(rawFields)) {
    fields[k] = toFieldSpec(k, v)
  }

  return {
    id: 'git-sim',
    label: 'Git Fundamentals Simulator',
    status: 'available',
    targets,
    neutralTargets: [
      GIT_TARGET_IDS.terminalOutput,
      GIT_TARGET_IDS.statusPanel,
      GIT_TARGET_IDS.graphPanel,
      GIT_TARGET_IDS.remotePanel,
    ],
    actions: GIT_CAPABILITIES.actions,
    fields,
  }
}

export const GIT_ADAPTER_CAPABILITIES: SimulatorCapabilities = normalizeGitCapabilities()

export const gitAdapter: SimulatorAdapter<GitState, GitAction> = {
  id: 'git-sim',
  capabilities: GIT_ADAPTER_CAPABILITIES,
  createInitialState: createInitialGitState,
  applyAction: (state, action) => applyGitAction(state as GitSimState, action),
  getFields: (state) => gitFields(state as GitSimState),
  getLastAction: (state) => (state as GitSimState).lastAction as ActionResult | null,
}
