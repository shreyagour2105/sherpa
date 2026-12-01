import type { CadState, Lesson } from '@sherpa/shared'

/** Describes what the learner actually built, read from the simulator state. */
export function completionSummary(lesson: Lesson, state: CadState): string {
  const extrude = [...state.features].reverse().find((f) => f.type === 'extrude')
  if (extrude && extrude.type === 'extrude') {
    const sketch = state.features.find((f) => f.type === 'sketch' && f.id === extrude.profileId)
    if (sketch && sketch.type === 'sketch') {
      const { width, height } = sketch.rectangle
      return `Lesson complete — you built a ${width} × ${height} × ${extrude.depth} mm solid block.`
    }
  }
  return `Lesson complete — ${lesson.title}.`
}
