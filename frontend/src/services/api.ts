import {
  API_LIMITS,
  API_ROUTES,
  ApiErrorSchema,
  GenerateLessonResponseSchema,
  HealthResponseSchema,
  OBSERVABILITY_ROUTES,
  ObservabilityOverviewSchema,
  SttResponseSchema,
  TutorAnswerSchema,
  TutorHintResponseSchema,
  type GenerateLessonRequest,
  type GenerateLessonResponse,
  type HealthResponse,
  type ObservabilityOverview,
  type ResponseSource,
  type SttResponse,
  type TutorAnswer,
  type TutorContext,
  type TutorHintResponse,
  type TutorTurn,
} from '@sherpa/shared'
import type { z } from 'zod'
import { offlineAnswer, offlineHint, offlineLesson } from './offline'

/** Error shown to learners: message is always human-readable. */
export class ApiClientError extends Error {
  readonly code: string
  readonly retryable: boolean
  readonly details?: { path: string; message: string }[]
  constructor(code: string, message: string, retryable: boolean, details?: { path: string; message: string }[]) {
    super(message)
    this.code = code
    this.retryable = retryable
    this.details = details
  }
}

function isAbort(error: unknown) {
  return error instanceof DOMException && error.name === 'AbortError'
}

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '')
const VISITOR_KEY = 'sherpa.visitor.v1'

/** Stable, anonymous per-browser id. It is only used to count distinct active devices. */
function visitorId(): string | null {
  if (typeof window === 'undefined') return null
  try {
    const saved = window.localStorage.getItem(VISITOR_KEY)
    if (saved && /^[A-Za-z0-9_-]{8,128}$/.test(saved)) return saved
    if (typeof crypto === 'undefined' || typeof crypto.getRandomValues !== 'function') return null
    const bytes = new Uint8Array(16)
    crypto.getRandomValues(bytes)
    const id = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
    window.localStorage.setItem(VISITOR_KEY, id)
    return id
  } catch {
    // Private mode / storage disabled: the server falls back to a salted IP+UA session.
    return null
  }
}

function withVisitor(headers?: HeadersInit): Headers {
  const next = new Headers(headers)
  const id = visitorId()
  if (id) next.set('x-sherpa-visitor', id)
  return next
}

async function request(path: string, init: RequestInit, timeoutMs: number, signal?: AbortSignal): Promise<Response> {
  const controller = new AbortController()
  const onAbort = () => controller.abort()
  signal?.addEventListener('abort', onAbort)
  const timer = window.setTimeout(() => controller.abort(new DOMException('timeout', 'TimeoutError')), timeoutMs)
  try {
    const url = path.startsWith('http') ? path : `${API_BASE}${path}`
    const res = await fetch(url, { ...init, headers: withVisitor(init.headers), signal: controller.signal })
    if (!res.ok) {
      let parsed: z.infer<typeof ApiErrorSchema> | null = null
      try {
        parsed = ApiErrorSchema.parse(await res.json())
      } catch {
        parsed = null
      }
      if (parsed) throw new ApiClientError(parsed.error.code, parsed.error.message, parsed.error.retryable, parsed.error.details)
      // No ApiError body: a proxy or static host answered, not the Sherpa server.
      throw new ApiClientError('UNREACHABLE', 'The Sherpa server is not reachable right now.', true)
    }
    return res
  } catch (error) {
    if (error instanceof ApiClientError) throw error
    if (signal?.aborted) throw new ApiClientError('CANCELLED', 'Cancelled.', true)
    if (isAbort(error) || (error instanceof DOMException && error.name === 'TimeoutError')) {
      throw new ApiClientError('UPSTREAM_TIMEOUT', 'This is taking too long. Please try again.', true)
    }
    throw new ApiClientError('UNREACHABLE', 'Could not reach the Sherpa server. Check that it is running and try again.', true)
  } finally {
    window.clearTimeout(timer)
    signal?.removeEventListener('abort', onAbort)
  }
}

async function postJson<T>(path: string, body: unknown, schema: z.ZodType<T>, timeoutMs: number, signal?: AbortSignal): Promise<T> {
  const res = await request(
    path,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
    timeoutMs,
    signal,
  )
  const parsed = schema.safeParse(await res.json().catch(() => null))
  if (!parsed.success) throw new ApiClientError('BAD_RESPONSE', 'The server sent an answer Sherpa could not read.', true)
  return parsed.data
}

export async function getHealth(signal?: AbortSignal): Promise<HealthResponse> {
  const res = await request(API_ROUTES.health.path, { method: 'GET' }, 5_000, signal)
  const parsed = HealthResponseSchema.safeParse(await res.json().catch(() => null))
  if (!parsed.success) throw new ApiClientError('BAD_RESPONSE', 'Unexpected health response.', true)
  return parsed.data
}

const unreachable = (err: unknown) => err instanceof ApiClientError && err.code === 'UNREACHABLE'

/** When the server can't be reached, answer from the same reviewed content the backend uses offline. */
export interface AskOptions {
  /** Recent conversation, oldest first; trimmed to the API limits here. */
  history?: TutorTurn[]
  detail?: 'brief' | 'detailed'
}

export async function askTutor(question: string, context: TutorContext, signal?: AbortSignal, options: AskOptions = {}): Promise<TutorAnswer> {
  const trimmed = question.trim().slice(0, API_LIMITS.questionChars)
  const history = (options.history ?? [])
    .filter((t) => t.text.trim())
    .slice(-API_LIMITS.historyTurns)
    .map((t) => ({ role: t.role, text: t.text.trim().slice(0, API_LIMITS.historyChars) }))
  const body = { question: trimmed, context, ...(history.length ? { history } : {}), ...(options.detail ? { detail: options.detail } : {}) }
  try {
    return await postJson(API_ROUTES.tutorAsk.path, body, TutorAnswerSchema, API_LIMITS.requestTimeoutMs, signal)
  } catch (err) {
    if (unreachable(err)) return offlineAnswer(trimmed, context, history)
    throw err
  }
}

/** `reason` is an optional backend extension (docs/backend-api.md); inactivity never calls the model. */
export async function getHint(
  context: TutorContext,
  reason: 'inactivity' | 'requested' | 'mistake',
  signal?: AbortSignal,
): Promise<TutorHintResponse> {
  try {
    return await postJson(API_ROUTES.tutorHint.path, { context, reason }, TutorHintResponseSchema, API_LIMITS.requestTimeoutMs, signal)
  } catch (err) {
    if (unreachable(err)) return offlineHint(context)
    throw err
  }
}

export interface SpeechAudio {
  blob: Blob
  source: ResponseSource
}

export async function synthesizeSpeech(text: string, signal?: AbortSignal): Promise<SpeechAudio> {
  const res = await request(
    API_ROUTES.tts.path,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: text.trim().slice(0, API_LIMITS.ttsChars), voice: 'ecto' }),
    },
    API_LIMITS.requestTimeoutMs,
    signal,
  )
  const source = res.headers.get('X-Sherpa-Source') === 'live' ? 'live' : 'fallback'
  return { blob: await res.blob(), source }
}

export async function transcribe(audio: Blob, signal?: AbortSignal): Promise<SttResponse> {
  if (audio.size > API_LIMITS.audioUploadBytes) {
    throw new ApiClientError('PAYLOAD_TOO_LARGE', 'That recording is too long. Keep questions under about a minute.', false)
  }
  const form = new FormData()
  const ext = audio.type.includes('ogg') ? 'ogg' : audio.type.includes('mp4') ? 'mp4' : 'webm'
  form.append('audio', audio, `question.${ext}`)
  const res = await request(API_ROUTES.stt.path, { method: 'POST', body: form }, API_LIMITS.requestTimeoutMs, signal)
  const parsed = SttResponseSchema.safeParse(await res.json().catch(() => null))
  if (!parsed.success) throw new ApiClientError('BAD_RESPONSE', 'Could not read the transcription.', true)
  return parsed.data
}

/** Optional source fields are a backend extension (docs/backend-api.md, proposal 1). */
export interface GenerateLessonInput extends GenerateLessonRequest {
  sourceText?: string
  sourceTitle?: string
  sourceUrl?: string
  sourceLicence?: string
  allowFallback?: boolean
}

export async function generateLesson(input: GenerateLessonInput, signal?: AbortSignal): Promise<GenerateLessonResponse> {
  try {
    return await postJson(API_ROUTES.generateLesson.path, input, GenerateLessonResponseSchema, 65_000, signal)
  } catch (err) {
    const fallback = unreachable(err) && input.allowFallback !== false ? offlineLesson(input.tool) : null
    if (fallback) return fallback
    throw err
  }
}

/**
 * Anonymous page-view beacon. Fire-and-forget; it never blocks navigation and is
 * ignored when the server is unreachable. Dashboard routes are filtered by the caller.
 */
export function recordPageView(path: string): void {
  const id = visitorId()
  const headers = new Headers({ 'Content-Type': 'application/json' })
  if (id) headers.set('x-sherpa-visitor', id)
  try {
    void fetch(`${API_BASE}${OBSERVABILITY_ROUTES.pageView.path}`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ path }),
      keepalive: true,
      credentials: 'omit',
    }).catch(() => undefined)
  } catch {
    // Telemetry must never break the learner experience.
  }
}

/** Reads the protected dashboard aggregate. The token is supplied per request and kept in sessionStorage. */
export async function getObservabilityOverview(
  windowMinutes: number,
  token: string,
  signal?: AbortSignal,
): Promise<ObservabilityOverview> {
  const res = await request(
    `${OBSERVABILITY_ROUTES.overview.path}?window=${encodeURIComponent(String(windowMinutes))}`,
    { method: 'GET', headers: { Authorization: `Bearer ${token}` } },
    10_000,
    signal,
  )
  const parsed = ObservabilityOverviewSchema.safeParse(await res.json().catch(() => null))
  if (!parsed.success) throw new ApiClientError('BAD_RESPONSE', 'The server sent observability data Sherpa could not read.', true)
  return parsed.data
}
