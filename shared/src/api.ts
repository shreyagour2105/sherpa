import { z } from 'zod'
import { DIFFICULTIES, LessonSchema, SimulatorIdSchema } from './lesson'
import { TutorContextSchema } from './tutor'

/** Proposed HTTP API. All JSON bodies are validated with these schemas on both ends. */
export const API_ROUTES = {
  health: { method: 'GET', path: '/api/health' },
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
} as const

export const ERROR_CODES = [
  'BAD_REQUEST',
  'VALIDATION_FAILED',
  'PAYLOAD_TOO_LARGE',
  'RATE_LIMITED',
  'NOT_FOUND',
  'NOT_IMPLEMENTED',
  'UPSTREAM_UNAVAILABLE',
  'UPSTREAM_TIMEOUT',
  'INCOMPATIBLE_LESSON',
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
export const HealthResponseSchema = z
  .object({
    status: z.literal('ok'),
    service: z.literal('sherpa-api'),
    version: z.string().max(40),
    time: z.iso.datetime(),
    integrations: z.object({ bedrock: IntegrationStatusSchema, elevenlabs: IntegrationStatusSchema }).strict(),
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
export const TutorHistoryTurnSchema = z
  .object({ role: z.enum(['learner', 'ecto']), text: z.string().trim().min(1).max(600) })
  .strict()
export type TutorHistoryTurn = z.infer<typeof TutorHistoryTurnSchema>

export const TutorAskRequestSchema = z
  .object({
    question: z.string().trim().min(1).max(API_LIMITS.questionChars),
    context: TutorContextSchema,
    history: z.array(TutorHistoryTurnSchema).max(6).optional(),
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
