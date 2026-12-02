import { matchFaq as sharedMatchFaq, type SimulatorId } from '@sherpa/shared'
import type { FaqEntry } from '../content/schemas'

/** Deterministic match of a question to a reviewed answer (fast path and offline fallback). */
export function matchFaq(entries: readonly FaqEntry[], question: string, simulator: SimulatorId): FaqEntry | undefined {
  return sharedMatchFaq(entries, question, simulator) as FaqEntry | undefined
}
