/**
 * Server configuration. Secrets are read from the environment only and are
 * never logged or returned to clients — only whether they are configured.
 */
export interface ServerConfig {
  port: number
  corsOrigins: string[]
  version: string
  integrations: { bedrock: boolean; elevenlabs: boolean }
}

const present = (value: string | undefined) => typeof value === 'string' && value.trim().length > 0

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const port = Number.parseInt(env.PORT ?? '8787', 10)
  return {
    port: Number.isFinite(port) && port > 0 ? port : 8787,
    corsOrigins: (env.CORS_ORIGINS ?? 'http://localhost:5173')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    version: env.APP_VERSION ?? '0.1.0',
    integrations: {
      bedrock: present(env.AWS_REGION) && present(env.BEDROCK_MODEL_ID),
      elevenlabs: present(env.ELEVENLABS_API_KEY),
    },
  }
}
