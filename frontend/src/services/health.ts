import type { HealthResponse } from '@sherpa/shared'
import { getHealth } from './api'

let cached: Promise<HealthResponse | null> | null = null

/** Server health, cached once a response succeeds. Transient failures can recover on the next check. */
export function serverHealth(): Promise<HealthResponse | null> {
  if (!cached) {
    cached = getHealth().catch(() => {
      cached = null
      return null
    })
  }
  return cached
}

/** Whether live text-to-speech is worth trying. Cached step audio is served regardless. */
export async function liveVoiceConfigured(): Promise<boolean> {
  const health = await serverHealth()
  return health?.integrations.elevenlabs === 'configured'
}

/** Forget the cached health, e.g. after the learner retries once the server is back. */
export function refreshHealth(): Promise<HealthResponse | null> {
  cached = null
  return serverHealth()
}
