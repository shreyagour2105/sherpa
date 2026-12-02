import type { Lesson } from '@sherpa/shared'
import type { ServerConfig } from './config'
import type { ContentStore } from './content/store'
import type { Logger } from './lib/logger'
import type { AudioCache } from './services/audioCache'
import type { VoiceClient } from './services/elevenlabs'
import type { GithubReader } from './services/github'
import type { AiDiagnostics } from './services/aiReliability'
import type { LlmClient } from './services/llm'
import type { ObservabilityStore } from './observability/store'
import type { HourlyBudget } from './services/resilience'

/** Everything the routes need. Optional clients are absent when not configured; routes then degrade honestly. */
export interface Deps {
  config: ServerConfig
  log: Logger
  content: ContentStore
  /** Runtime TTS cache (not committed; pre-generated narration lives in content/audio). */
  runtimeAudio: AudioCache
  llm?: LlmClient
  budget?: HourlyBudget
  voice?: VoiceClient
  github?: GithubReader
  /** Recently generated lessons, so hints/tutor can resolve their steps. */
  generated: Map<string, Lesson>
  /** Sanitised AI provider status for /api/health. */
  ai: AiDiagnostics
  /** When this server process started, and which checkout it runs from (basename only). */
  instance: { startedAt: string; workspace: string }
  /** Real request/page-view metrics with a file-backed event log. */
  observability: ObservabilityStore
}

const MAX_GENERATED = 50

export function rememberLesson(d: Deps, lesson: Lesson): void {
  d.generated.delete(lesson.id)
  d.generated.set(lesson.id, lesson)
  while (d.generated.size > MAX_GENERATED) d.generated.delete(d.generated.keys().next().value as string)
}

export const findLesson = (d: Deps, id: string): Lesson | undefined => d.content.lessons.get(id) ?? d.generated.get(id)
