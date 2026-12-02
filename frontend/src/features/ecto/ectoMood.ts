import type { Emotion } from '@sherpa/shared'
import type { EctoMood } from './Ecto'

export interface EctoMoodInput {
  lessonStatus: 'in_progress' | 'completed'
  tutor: 'idle' | 'recording' | 'transcribing' | 'thinking' | 'generating_speech' | 'buffering' | 'speaking' | 'error'
  speaking: boolean
  demonstrating: boolean
  hasMistake: boolean
  stepEmotion?: Emotion
}

/** One place that decides Ecto's face, in priority order. */
export function ectoMood(input: EctoMoodInput): EctoMood {
  if (input.tutor === 'recording') return 'listening'
  if (input.tutor === 'transcribing' || input.tutor === 'thinking' || input.tutor === 'generating_speech' || input.tutor === 'buffering') {
    return 'thinking'
  }
  if (input.speaking || input.tutor === 'speaking') return 'talking'
  if (input.lessonStatus === 'completed') return 'success'
  if (input.hasMistake) return 'confused'
  if (input.demonstrating) return 'pointing'
  return moodFromEmotion(input.stepEmotion)
}

/** Maps the lesson's authored `emotion` onto a mood for the resting state. */
export function moodFromEmotion(emotion: Emotion | undefined): EctoMood {
  switch (emotion) {
    case 'celebrating':
      return 'success'
    case 'concerned':
      return 'confused'
    case 'curious':
      return 'thinking'
    default:
      return 'idle'
  }
}
