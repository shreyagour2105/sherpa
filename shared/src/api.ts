import { z } from 'zod'
import { DIFFICULTIES, LessonSchema, SimulatorIdSchema } from './lesson'
import { TutorContextSchema } from './tutor'

/** Proposed HTTP API. All JSON bodies are validated with these schemas on both ends. */
export const API_ROUTES = {
  health: { method: 'GET', path: '/api/health' },
  authSession: { method: 'GET', path: '/api/auth/session' },
  accountProfile: { method: 'GET', path: '/api/account/profile' },
  accountProgress: { method: 'GET', path: '/api/account/progress' },
  accountProgressSync: { method: 'POST', path: '/api/account/progress' },
  generateLesson: { method: 'POST', path: '/api/lessons/generate' },
  tutorAsk: { method: 'POST', path: '/api/tutor/ask' },
  tutorHint: { method: 'POST', path: '/api/tutor/hint' },
  tts: { method: 'POST', path: '/api/voice/tts' },
  stt: { method: 'POST', path: '/api/voice/stt' },
  githubTour: { method: 'POST', path: '/api/github/tour' },
} as const

export const API_LIMITS = {
  jsonBodyBytes: 32 * 1024,
  audioUploadBytes: 2 * 1024 * 1024,
  questionChars: 1000,
  topicChars: 300,
  ttsChars: 1200,
  requestTimeoutMs: 20_000,
  /** Recent conversation sent with a tutor question: turns and characters per turn. */
  historyTurns: 8,
  historyChars: 800,
} as const

/**
 * Why Ecto answered from reviewed offline guidance instead of live AI. Sent with every fallback
 * answer so the learner sees the real reason and whether retrying can help.
 */
export const AI_FALLBACK_CATEGORIES = [
  'not_configured',
  'provider_unavailable',
  'rate_limited',
  'auth_config',
  'model_unavailable',
  'timeout',
  'invalid_output',
  'blocked',
  'circuit_open',
  'budget_exhausted',
  'network',
] as const
export const AiFallbackCategorySchema = z.enum(AI_FALLBACK_CATEGORIES)
export type AiFallbackCategory = z.infer<typeof AiFallbackCategorySchema>

export const AiNoticeSchema = z
  .object({
    category: AiFallbackCategorySchema,
    message: z.string().min(1).max(300),
    retryable: z.boolean(),
    retryAfterSeconds: z.number().int().min(1).max(3600).optional(),
    /** True when the answer text comes from reviewed offline material relevant to the question. */
    offlineAnswerAvailable: z.boolean(),
  })
  .strict()
export type AiNotice = z.infer<typeof AiNoticeSchema>

export const ERROR_CODES = [
  'BAD_REQUEST',
  'UNAUTHORIZED',
  'FORBIDDEN',
  'VALIDATION_FAILED',
  'PAYLOAD_TOO_LARGE',
  'RATE_LIMITED',
  'NOT_FOUND',
  'NOT_IMPLEMENTED',
  'UPSTREAM_UNAVAILABLE',
  'UPSTREAM_TIMEOUT',
  'INCOMPATIBLE_LESSON',
  'UNAUTHORIZED',
  'OBSERVABILITY_DISABLED',
  'INTERNAL',
] as const
export const ErrorCodeSchema = z.enum(ERROR_CODES)
export type ErrorCode = z.infer<typeof ErrorCodeSchema>

export const ApiErrorSchema = z
  .object({
    error: z
      .object({
        code: ErrorCodeSchema,
        message: z.string().max(500),
        retryable: z.boolean(),
        details: z.array(z.object({ path: z.string().max(200), message: z.string().max(300) })).max(30).optional(),
      })
      .strict(),
  })
  .strict()
export type ApiError = z.infer<typeof ApiErrorSchema>

/**
 * `live` = produced by the real AI/voice service for this request.
 * `fallback` = cached or offline content; the UI must label it as such.
 */
export const ResponseSourceSchema = z.enum(['live', 'fallback'])
export type ResponseSource = z.infer<typeof ResponseSourceSchema>

export const TutorAnswerOriginSchema = z.enum([
  'live_gemini',
  'live_bedrock',
  'fallback_provider',
  'offline_reviewed',
  'unavailable_fallback',
])
export type TutorAnswerOrigin = z.infer<typeof TutorAnswerOriginSchema>

// GET /api/health
export const IntegrationStatusSchema = z.enum(['configured', 'not_configured'])

/** Sanitised AI provider diagnostics: never keys, prompts or learner text. */
export const AiStatusSchema = z
  .object({
    provider: z.enum(['gemini', 'bedrock', 'none']),
    /** online: last call succeeded or none failed yet · degraded: recent failures · offline: circuit open or not configured. */
    status: z.enum(['online', 'degraded', 'offline', 'not_configured']),
    primaryModel: z.string().max(80).optional(),
    secondaryModel: z.string().max(80).optional(),
    circuit: z.enum(['closed', 'open', 'half_open']).optional(),
    retryInSeconds: z.number().int().min(0).max(3600).optional(),
    lastSuccessAt: z.iso.datetime().optional(),
    lastFailure: z.object({ category: AiFallbackCategorySchema, at: z.iso.datetime(), httpStatus: z.number().int().optional() }).strict().optional(),
  })
  .strict()
export type AiStatus = z.infer<typeof AiStatusSchema>

export const HealthResponseSchema = z
  .object({
    status: z.literal('ok'),
    service: z.literal('sherpa-api'),
    version: z.string().max(40),
    time: z.iso.datetime(),
    integrations: z.object({ bedrock: IntegrationStatusSchema, elevenlabs: IntegrationStatusSchema }).strict(),
    auth: z.object({ supabase: IntegrationStatusSchema, googleOAuth: IntegrationStatusSchema }).strict().optional(),
    ai: AiStatusSchema.optional(),
    /** Lets tools confirm that the server on this port belongs to the expected checkout. */
    instance: z.object({ startedAt: z.iso.datetime(), workspace: z.string().max(64) }).strict().optional(),
  })
  .strict()
export type HealthResponse = z.infer<typeof HealthResponseSchema>

// POST /api/lessons/generate
export const GenerateLessonRequestSchema = z
  .object({
    tool: SimulatorIdSchema,
    topic: z.string().trim().min(3).max(API_LIMITS.topicChars),
    difficulty: z.enum(DIFFICULTIES).default('beginner'),
  })
  .strict()
export type GenerateLessonRequest = z.infer<typeof GenerateLessonRequestSchema>
export const GenerateLessonResponseSchema = z
  .object({ lesson: LessonSchema, source: ResponseSourceSchema, model: z.string().max(120).optional() })
  .strict()
export type GenerateLessonResponse = z.infer<typeof GenerateLessonResponseSchema>

// POST /api/tutor/ask
export const TutorTurnSchema = z
  .object({ role: z.enum(['learner', 'ecto']), text: z.string().trim().min(1).max(API_LIMITS.historyChars) })
  .strict()
export type TutorTurn = z.infer<typeof TutorTurnSchema>
export const TutorHistoryTurnSchema = TutorTurnSchema
export type TutorHistoryTurn = TutorTurn

export const TutorAskRequestSchema = z
  .object({
    question: z.string().trim().min(1).max(API_LIMITS.questionChars),
    context: TutorContextSchema,
    /** Recent conversation, oldest first, so follow-up questions make sense. Treated as untrusted data. */
    history: z.array(TutorTurnSchema).max(API_LIMITS.historyTurns).optional(),
    /** brief (default) is short enough to read aloud; detailed allows a longer technical explanation. */
    detail: z.enum(['brief', 'detailed']).optional(),
  })
  .strict()
export type TutorAskRequest = z.infer<typeof TutorAskRequestSchema>
export const TutorAnswerSchema = z
  .object({
    answer: z.string().min(1).max(2000),
    source: ResponseSourceSchema,
    origin: TutorAnswerOriginSchema.optional(),
    /** Optional control Ecto may point at; validated against simulator capabilities client-side. */
    suggestedTarget: z.string().max(80).optional(),
    /** Present whenever source is 'fallback': why live AI wasn't used and what the learner can do. */
    notice: AiNoticeSchema.optional(),
  })
  .strict()
export type TutorAnswer = z.infer<typeof TutorAnswerSchema>

// POST /api/tutor/hint
export const TutorHintRequestSchema = z.object({ context: TutorContextSchema }).strict()
export type TutorHintRequest = z.infer<typeof TutorHintRequestSchema>
export const TutorHintResponseSchema = z
  .object({
    hint: z.string().min(1).max(600),
    source: ResponseSourceSchema,
    origin: TutorAnswerOriginSchema.optional(),
    suggestedTarget: z.string().max(80).optional(),
  })
  .strict()
export type TutorHintResponse = z.infer<typeof TutorHintResponseSchema>

// POST /api/voice/tts  -> 200 audio/mpeg body, or ApiError JSON
export const TtsRequestSchema = z
  .object({ text: z.string().trim().min(1).max(API_LIMITS.ttsChars), voice: z.enum(['ecto']).default('ecto') })
  .strict()
export type TtsRequest = z.infer<typeof TtsRequestSchema>

// POST /api/voice/stt  (multipart/form-data, field "audio", <= 2 MB) -> JSON
export const SttResponseSchema = z
  .object({ transcript: z.string().max(API_LIMITS.questionChars), source: ResponseSourceSchema })
  .strict()
export type SttResponse = z.infer<typeof SttResponseSchema>

// POST /api/github/tour (read-only public repository tour)
export const GITHUB_REPO_URL_PATTERN = /^https:\/\/github\.com\/[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}\/?$/
export const GithubTourRequestSchema = z
  .object({ repoUrl: z.string().trim().max(200).regex(GITHUB_REPO_URL_PATTERN, 'Must be https://github.com/<owner>/<repo>') })
  .strict()
export type GithubTourRequest = z.infer<typeof GithubTourRequestSchema>
export const GithubTourResponseSchema = z
  .object({
    repository: z
      .object({
        owner: z.string().max(39),
        name: z.string().max(100),
        description: z.string().max(400).nullable(),
        defaultBranch: z.string().max(100),
      })
      .strict(),
    stops: z
      .array(z.object({ path: z.string().max(300), title: z.string().max(120), explanation: z.string().max(800) }).strict())
      .min(1)
      .max(12),
    source: ResponseSourceSchema,
  })
  .strict()
export type GithubTourResponse = z.infer<typeof GithubTourResponseSchema>
