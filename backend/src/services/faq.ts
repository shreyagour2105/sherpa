import type { SimulatorId } from '@sherpa/shared'
import type { FaqEntry } from '../content/schemas'

const norm = (s: string) =>
  ` ${s
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')} `

/** Deterministic match of a question to a reviewed answer (fast path and offline fallback). */
export function matchFaq(entries: readonly FaqEntry[], question: string, simulator: SimulatorId): FaqEntry | undefined {
  const q = norm(question)
  let best: { e: FaqEntry; score: number } | undefined
  for (const e of entries) {
    if (!e.simulators.includes(simulator)) continue
    // Word-start match: "branch" matches "branches", but "git" does not match "digit".
    const hit = e.keywordGroups.every((group) => group.some((k) => q.includes(norm(k).trimEnd())))
    if (!hit) continue
    const score = e.keywordGroups.length
    if (!best || score > best.score) best = { e, score }
  }
  return best?.e
}
