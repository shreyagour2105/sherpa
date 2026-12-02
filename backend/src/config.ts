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
  /** Explicit ordered provider preference list (e.g. LLM_PROVIDER_ORDER=gemini,bedrock). */
  providerOrder: ('gemini' | 'bedrock')[]
  gemini: { apiKey?: string; model: string; fallbackModel?: string; configured: boolean }
  bedrock: { region?: string; modelId?: string; timeoutMs: number; maxTokensLesson: number; maxTokensTutor: number }
  /** Reliability and spending limits shared by every AI provider. */
  ai: { perCallTimeoutMs: number; tutorBudgetMs: number; maxAttempts: number; perMinute: number; perDay: number; breakerThreshold: number; breakerOpenMs: number }
  budget: { maxRequestsPerHour: number; maxTokensPerHour: number; maxConcurrentLlm: number }
  elevenlabs: { apiKey?: string; voiceId?: string; ttsModel: string; sttModel: string; timeoutMs: number }
  github: { token?: string; tourEnabled: boolean }
  /** Directory holding content/ (lessons, sources, audio). */
  contentDir?: string
  /** Directory holding the built React frontend (frontend/dist). */
  frontendDir?: string
  supabase: {
    url?: string
    anonKey?: string
    jwtSecret?: string
    configured: boolean
    publicKeyKind?: 'legacy_anon' | 'publishable'
    diagnostic: 'configured' | 'missing' | 'invalid_url' | 'invalid_public_key' | 'project_mismatch'
  }
  auth: { googleOAuthConfigured: boolean }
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

/** Removes copy/paste whitespace and one matching pair of surrounding quotes. */
function cleanEnvValue(v: string | undefined): string | undefined {
  const trimmed = v?.trim()
  if (!trimmed || trimmed.startsWith('<')) return undefined
  const first = trimmed[0]
  if ((first === '"' || first === "'") && trimmed.at(-1) === first) {
    const unquoted = trimmed.slice(1, -1).trim()
    return unquoted || undefined
  }
  return trimmed
}

function inspectSupabaseUrl(url: string): { valid: boolean; projectRef?: string } {
  try {
    const parsed = new URL(url)
    const match = /^([a-z0-9]+)\.supabase\.co$/i.exec(parsed.hostname)
    if (parsed.protocol === 'https:' && match?.[1]) return { valid: true, projectRef: match[1].toLowerCase() }
    if (parsed.protocol === 'http:' && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')) {
      return { valid: true }
    }
    return { valid: false }
  } catch {
    return { valid: false }
  }
}

function validateSupabasePublicKey(
  rawKey: string | undefined,
  projectRef: string | undefined,
): { key?: string; kind?: 'legacy_anon' | 'publishable'; diagnostic: ServerConfig['supabase']['diagnostic'] } {
  const key = cleanEnvValue(rawKey)
  if (!key) return { diagnostic: 'missing' }

  if (/^sb_publishable_[A-Za-z0-9_-]{16,}$/.test(key)) {
    return { key, kind: 'publishable', diagnostic: 'configured' }
  }

  const segments = key.split('.')
  if (segments.length !== 3 || !segments.every((part) => /^[A-Za-z0-9_-]+$/.test(part))) {
    return { diagnostic: 'invalid_public_key' }
  }
  try {
    const header = JSON.parse(Buffer.from(segments[0]!, 'base64url').toString('utf8')) as Record<string, unknown>
    const payload = JSON.parse(Buffer.from(segments[1]!, 'base64url').toString('utf8')) as Record<string, unknown>
    if (header.alg !== 'HS256' || payload.role !== 'anon') return { diagnostic: 'invalid_public_key' }
    if (projectRef && typeof payload.ref === 'string' && payload.ref.toLowerCase() !== projectRef) {
      return { diagnostic: 'project_mismatch' }
    }
    if (typeof payload.exp === 'number' && payload.exp <= Math.floor(Date.now() / 1000)) {
      return { diagnostic: 'invalid_public_key' }
    }
    return { key, kind: 'legacy_anon', diagnostic: 'configured' }
  } catch {
    return { diagnostic: 'invalid_public_key' }
  }
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const port = Number.parseInt(env.PORT ?? '8787', 10)
  const voiceId = value(env.ELEVENLABS_VOICE_ID)
  const llmProvider: 'bedrock' | 'gemini' = env.LLM_PROVIDER?.trim().toLowerCase() === 'gemini' ? 'gemini' : 'bedrock'
  const rawOrder = value(env.LLM_PROVIDER_ORDER)
  const providerOrder = rawOrder
    ? rawOrder
        .split(',')
        .map((p) => p.trim().toLowerCase())
        .filter((p): p is 'gemini' | 'bedrock' => p === 'gemini' || p === 'bedrock')
    : [llmProvider]
  const supabase = (() => {
    const url = cleanEnvValue(env.SUPABASE_URL) ?? cleanEnvValue(env.VITE_SUPABASE_URL)
    const inspectedUrl = url ? inspectSupabaseUrl(url) : { valid: false }
    const rawPublicKey =
      env.SUPABASE_ANON_KEY ??
      env.SUPABASE_PUBLISHABLE_KEY ??
      env.VITE_SUPABASE_ANON_KEY ??
      env.VITE_SUPABASE_PUBLISHABLE_KEY
    const checked = validateSupabasePublicKey(rawPublicKey, inspectedUrl.projectRef)
    const jwtSecret = value(env.SUPABASE_JWT_SECRET)
    return {
      url: inspectedUrl.valid ? url : undefined,
      anonKey: inspectedUrl.valid ? checked.key : undefined,
      jwtSecret,
      configured: Boolean(inspectedUrl.valid && checked.key),
      publicKeyKind: checked.kind,
      diagnostic: (!url ? 'missing' : !inspectedUrl.valid ? 'invalid_url' : checked.diagnostic) as ServerConfig['supabase']['diagnostic'],
    }
  })()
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
    llmProvider,
    providerOrder: providerOrder.length > 0 ? providerOrder : [llmProvider],
    gemini: {
      apiKey: value(env.GEMINI_API_KEY),
      model: value(env.GEMINI_MODEL) ?? 'gemini-3.1-flash-lite',
      fallbackModel: value(env.GEMINI_FALLBACK_MODEL),
      configured: (llmProvider === 'gemini' || (rawOrder?.toLowerCase().includes('gemini') ?? false)) && present(env.GEMINI_API_KEY),
    },
    bedrock: {
      region: value(env.AWS_REGION),
      modelId: value(env.BEDROCK_MODEL_ID),
      timeoutMs: int(env.BEDROCK_TIMEOUT_MS, 18_000, 1_000, 60_000),
      maxTokensLesson: int(env.BEDROCK_MAX_TOKENS_LESSON, 3_000, 256, 8_000),
      maxTokensTutor: int(env.BEDROCK_MAX_TOKENS_TUTOR, 500, 64, 2_000),
    },
    ai: {
      perCallTimeoutMs: int(env.AI_CALL_TIMEOUT_MS, 12_000, 1_000, 60_000),
      // Must stay below API_LIMITS.requestTimeoutMs (20 s) so a slow provider ends in a labelled fallback, not an HTTP 504.
      tutorBudgetMs: int(env.AI_TUTOR_BUDGET_MS, 16_500, 2_000, 18_000),
      maxAttempts: int(env.AI_MAX_ATTEMPTS, 3, 1, 5),
      perMinute: int(env.AI_REQUESTS_PER_MINUTE, 60, 1, 10_000),
      perDay: int(env.AI_DAILY_REQUEST_LIMIT, 2_000, 1, 1_000_000),
      breakerThreshold: int(env.AI_BREAKER_THRESHOLD, 4, 1, 50),
      breakerOpenMs: int(env.AI_BREAKER_OPEN_MS, 30_000, 1_000, 600_000),
    },
    budget: {
      maxRequestsPerHour: int(env.LLM_MAX_REQUESTS_PER_HOUR, 600, 10, 100_000),
      maxTokensPerHour: int(env.LLM_MAX_TOKENS_PER_HOUR, 500_000, 1_000, 50_000_000),
      maxConcurrentLlm: int(env.LLM_MAX_CONCURRENT, 8, 1, 64),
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
    frontendDir: value(env.FRONTEND_DIR),
    supabase,
    auth: {
      googleOAuthConfigured:
        bool(env.GOOGLE_OAUTH_ENABLED) ||
        bool(env.VITE_GOOGLE_OAUTH_ENABLED) ||
        present(env.SUPABASE_GOOGLE_CLIENT_ID) ||
        (supabase.diagnostic === 'configured' && Boolean(supabase.url && supabase.anonKey)),
    },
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
