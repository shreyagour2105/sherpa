import type { Emotion } from '@sherpa/shared'

export interface EctoMoodInput {
  status: 'in_progress' | 'completed'
  hasMistake: boolean
  hintVisible: boolean
  stepEmotion?: Emotion
}

/** Ecto reacts to what the learner just did, falling back to the lesson's authored emotion. */
export function ectoEmotion({ status, hasMistake, hintVisible, stepEmotion }: EctoMoodInput): Emotion {
  if (status === 'completed') return 'celebrating'
  if (hasMistake) return 'concerned'
  if (hintVisible) return 'curious'
  return stepEmotion ?? 'encouraging'
}
