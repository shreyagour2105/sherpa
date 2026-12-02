import { randomBytes } from 'node:crypto'
import path from 'node:path'

/**
 * Server configuration. Secrets are read from the environment only and are
 * never logged or returned to clients — only whether they are configured.
 * AWS credentials are NOT read here: the AWS SDK uses its default provider
 * chain (aws configure / SSO / env vars / IAM role).
 */
export interface ServerConfig {
  port: number
  corsOrigins: string[]
  version: string
  logLevel: string
  trustProxy: boolean
  integrations: { bedrock: boolean; elevenlabs: boolean }
  /** Which AI provider to use. Bedrock is the production choice; gemini is a temporary, explicit backup. */
  llmProvider: 'bedrock' | 'gemini'
  gemini: { apiKey?: string; model: string; fallbackModel?: string; configured: boolean }
  bedrock: { region?: string; modelId?: string; timeoutMs: number; maxTokensLesson: number; maxTokensTutor: number }
  elevenlabs: { apiKey?: string; voiceId?: string; ttsModel: string; sttModel: string; timeoutMs: number }
  github: { token?: string; tourEnabled: boolean }
  /** Directory holding content/ (lessons, sources, audio). */
  contentDir?: string
  observability: {
    /** Recording can be switched off for local experiments; it is on by default. */
    enabled: boolean
    /** Bearer token for the dashboard API. Absent = dashboard disabled, traffic still recorded. */
    adminToken?: string
    /** Append-only JSONL event log directory. */
    dir: string
    retentionDays: number
    maxEvents: number
    /** HMAC salt for anonymous session IDs; a random per-process salt is used unless set. */
    sessionSalt: string
  }
}

/** Treats empty values and `<placeholder>` values from .env.example as unset. */
const value = (v: string | undefined) => {
  const s = v?.trim()
  return s && !s.startsWith('<') ? s : undefined
}
const present = (v: string | undefined) => value(v) !== undefined
const int = (v: string | undefined, fallback: number, min: number, max: number) => {
  const n = Number.parseInt(v ?? '', 10)
  return Number.isFinite(n) && n >= min && n <= max ? n : fallback
}
const bool = (v: string | undefined) => v === 'true' || v === '1'

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const port = Number.parseInt(env.PORT ?? '8787', 10)
  const voiceId = value(env.ELEVENLABS_VOICE_ID)
  const adminToken = value(env.OBSERVABILITY_ADMIN_TOKEN)
  return {
    port: Number.isFinite(port) && port >= 0 ? port : 8787,
    corsOrigins: (env.CORS_ORIGINS ?? 'http://localhost:5173')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    version: env.APP_VERSION ?? '0.1.0',
    logLevel: env.LOG_LEVEL ?? (env.NODE_ENV === 'test' ? 'silent' : 'info'),
    trustProxy: env.TRUST_PROXY === undefined ? true : bool(env.TRUST_PROXY),
    integrations: {
      bedrock: present(env.AWS_REGION) && present(env.BEDROCK_MODEL_ID),
      elevenlabs: present(env.ELEVENLABS_API_KEY) && voiceId !== undefined,
    },
    llmProvider: env.LLM_PROVIDER?.trim().toLowerCase() === 'gemini' ? 'gemini' : 'bedrock',
    gemini: {
      apiKey: value(env.GEMINI_API_KEY),
      model: value(env.GEMINI_MODEL) ?? 'gemini-3.7-flash',
      fallbackModel: value(env.GEMINI_FALLBACK_MODEL),
      configured: env.LLM_PROVIDER?.trim().toLowerCase() === 'gemini' && present(env.GEMINI_API_KEY),
    },
    bedrock: {
      region: value(env.AWS_REGION),
      modelId: value(env.BEDROCK_MODEL_ID),
      timeoutMs: int(env.BEDROCK_TIMEOUT_MS, 18_000, 1_000, 60_000),
      maxTokensLesson: int(env.BEDROCK_MAX_TOKENS_LESSON, 3_000, 256, 8_000),
      maxTokensTutor: int(env.BEDROCK_MAX_TOKENS_TUTOR, 500, 64, 2_000),
    },
    elevenlabs: {
      apiKey: value(env.ELEVENLABS_API_KEY),
      voiceId,
      ttsModel: env.ELEVENLABS_TTS_MODEL ?? 'eleven_multilingual_v2',
      sttModel: env.ELEVENLABS_STT_MODEL ?? 'scribe_v1',
      timeoutMs: int(env.ELEVENLABS_TIMEOUT_MS, 15_000, 1_000, 60_000),
    },
    github: { token: value(env.GITHUB_TOKEN), tourEnabled: bool(env.GITHUB_TOUR_ENABLED) },
    contentDir: value(env.CONTENT_DIR),
    observability: {
      enabled: env.OBSERVABILITY_ENABLED === undefined || bool(env.OBSERVABILITY_ENABLED),
      // A short token is treated as unset: it would be trivial to guess.
      adminToken: adminToken && adminToken.length >= 16 ? adminToken : undefined,
      dir: value(env.OBSERVABILITY_DIR) ?? path.resolve(process.cwd(), 'data', 'observability'),
      retentionDays: int(env.OBSERVABILITY_RETENTION_DAYS, 7, 1, 30),
      maxEvents: int(env.OBSERVABILITY_MAX_EVENTS, 50_000, 1_000, 500_000),
      sessionSalt: value(env.OBSERVABILITY_SESSION_SALT) ?? randomBytes(32).toString('hex'),
    },
  }
}
