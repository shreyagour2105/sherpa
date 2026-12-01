import type { HealthResponse } from '@sherpa/shared'
import { getHealth } from './api'

let cached: Promise<HealthResponse | null> | null = null

/** Server health, fetched once per page load. null = server unreachable. */
export function serverHealth(): Promise<HealthResponse | null> {
  cached ??= getHealth().catch(() => null)
  return cached
}

/** Whether live text-to-speech is worth trying. Cached step audio is served regardless. */
export async function liveVoiceConfigured(): Promise<boolean> {
  const health = await serverHealth()
  return health?.integrations.elevenlabs === 'configured'
}
