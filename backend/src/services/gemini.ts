import type { Logger } from '../lib/logger'
import { AppError, isAbortError } from '../validation/http'
import type { LlmClient, LlmRequest, LlmResult } from './llm'

/**
 * TEMPORARY BACKUP PROVIDER — Google Gemini API (AI Studio key).
 *
 * The production AI service for Sherpa is AWS Bedrock. This client exists only because the team's
 * AWS accounts are currently blocked from Bedrock ("Operation not allowed" during new-account
 * verification). It is used only when LLM_PROVIDER=gemini is set explicitly, it implements the same
 * LlmClient interface, and every response still goes through the same schema and capability validation.
 */
const BASE = 'https://generativelanguage.googleapis.com/v1beta'
const RETRYABLE_HTTP_STATUSES = new Set([429, 502, 503, 504])
const TRANSIENT_BACKOFF_MS = [300, 800] as const
const MAX_RESPONSE_BYTES = 256 * 1024
const MAX_RETRY_AFTER_MS = 5_000

export interface GeminiOptions {
  apiKey: string
  model: string
  fallbackModel?: string
  timeoutMs: number
  log?: Logger
  fetchImpl?: typeof fetch
  retryDelaysMs?: readonly number[]
}

const normalizeModel = (m: string) => m.trim().replace(/^models\//, '')

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve()
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason)
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    const onAbort = () => {
      clearTimeout(timer)
      reject(signal?.reason)
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

export class GeminiLlm implements LlmClient {
  readonly modelId: string
  private readonly o: GeminiOptions & { model: string; fallbackModel?: string; retryDelaysMs: readonly number[] }
  private readonly fetchImpl: typeof fetch

  constructor(options: GeminiOptions) {
    const model = normalizeModel(options.model)
    const fallback = options.fallbackModel ? normalizeModel(options.fallbackModel) : undefined
    this.o = {
      ...options,
      model,
      fallbackModel: fallback && fallback !== model ? fallback : undefined,
      retryDelaysMs: options.retryDelaysMs ?? TRANSIENT_BACKOFF_MS,
    }
    this.modelId = `gemini:${model}`
    this.fetchImpl = options.fetchImpl ?? fetch
  }

  async complete(req: LlmRequest): Promise<LlmResult> {
    try {
      return await this.completeWithRetries(this.o.model, req, false)
    } catch (primaryErr) {
      if (req.signal?.aborted || !this.o.fallbackModel || !shouldTrySecondary(primaryErr)) {
        throw primaryErr
      }
      this.o.log?.warn(
        {
          provider: 'gemini',
          primaryModel: this.o.model,
          fallbackModel: this.o.fallbackModel,
          code: (primaryErr as AppError).code,
          reason: (primaryErr as AppError).message,
        },
        'gemini primary model failed; trying configured secondary model',
      )
      return await this.completeWithRetries(this.o.fallbackModel, req, true)
    }
  }

  private async completeWithRetries(model: string, req: LlmRequest, isFallback: boolean): Promise<LlmResult> {
    const maxAttempts = 1 + this.o.retryDelaysMs.length
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await this.completeOnce(model, req, attempt, isFallback)
      } catch (err) {
        const retryableTransient = isTransientRetryable(err)
        if (!retryableTransient || attempt >= maxAttempts || req.signal?.aborted) {
          throw err
        }
        const retryAfterMs = (err as { retryAfterMs?: number }).retryAfterMs
        const baseDelay = retryAfterMs ?? (this.o.retryDelaysMs[attempt - 1] ?? 500)
        const jitter = retryAfterMs ? 0 : Math.floor(Math.random() * Math.max(1, Math.floor(baseDelay * 0.25)))
        this.o.log?.warn(
          {
            provider: 'gemini',
            model,
            attempt,
            maxAttempts,
            delayMs: baseDelay + jitter,
            code: (err as AppError).code,
            reason: (err as AppError).message,
            isFallback,
          },
          'gemini transient error; retrying',
        )
        await sleep(baseDelay + jitter, req.signal)
      }
    }
    throw new AppError('UPSTREAM_UNAVAILABLE', 'The AI service is temporarily unavailable.')
  }

  private async completeOnce(model: string, req: LlmRequest, attempt: number, isFallback: boolean): Promise<LlmResult> {
    const started = Date.now()
    const timeout = AbortSignal.timeout(req.timeoutMs ?? this.o.timeoutMs)
    const signal = req.signal ? AbortSignal.any([req.signal, timeout]) : timeout
    let httpStatus: number | undefined
    try {
      const res = await this.fetchImpl(`${BASE}/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        signal,
        // API key in a header, never in the URL, so it cannot leak into logs.
        headers: { 'content-type': 'application/json', 'x-goog-api-key': this.o.apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: req.system }] },
          contents: [{ role: 'user', parts: [{ text: req.user }] }],
          generationConfig: {
            maxOutputTokens: Math.max(req.maxTokens, 2048),
            temperature: req.temperature ?? 0.2,
            responseMimeType: 'application/json',
          },
        }),
      })
      httpStatus = res.status
      if (!res.ok) {
        const latencyMs = Date.now() - started
        const retryAfterMs = parseRetryAfterMs(res.headers.get('retry-after'))
        this.o.log?.warn({ provider: 'gemini', model, httpStatus, latencyMs, attempt, isFallback }, 'gemini HTTP error')
        throw geminiHttpError(res.status, retryAfterMs)
      }
      const rawText = await res.text()
      if (rawText.length > MAX_RESPONSE_BYTES) {
        throw new AppError('UPSTREAM_UNAVAILABLE', 'The AI service returned an oversized response.', { retryable: false })
      }
      let json: {
        candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[]
        promptFeedback?: { blockReason?: string }
      }
      try {
        json = JSON.parse(rawText) as typeof json
      } catch {
        throw new AppError('UPSTREAM_UNAVAILABLE', 'The AI service returned malformed JSON.', { retryable: true })
      }
      const latencyMs = Date.now() - started
      if (json.promptFeedback?.blockReason) {
        this.o.log?.warn(
          { provider: 'gemini', model, httpStatus, latencyMs, attempt, isFallback, blockReason: json.promptFeedback.blockReason },
          'gemini blocked request',
        )
        throw new AppError('BAD_REQUEST', 'The AI service declined this request.')
      }
      const c = json.candidates?.[0]
      const finishReason = c?.finishReason === 'MAX_TOKENS' ? 'max_tokens' : c?.finishReason
      const text = (c?.content?.parts ?? []).map((p) => p.text ?? '').join('')
      this.o.log?.info(
        { provider: 'gemini', model, httpStatus, latencyMs, finishReason: finishReason ?? 'unknown', attempt, isFallback },
        'gemini inference ok',
      )
      return { text, stopReason: finishReason, latencyMs, provider: 'gemini', isFallbackProvider: isFallback }
    } catch (e) {
      if (e instanceof AppError) throw e
      const latencyMs = Date.now() - started
      if (timeout.aborted || isAbortError(e)) {
        this.o.log?.warn({ provider: 'gemini', model, httpStatus, latencyMs, attempt, isFallback, code: 'UPSTREAM_TIMEOUT' }, 'gemini request timed out')
        throw new AppError('UPSTREAM_TIMEOUT', 'The AI service did not answer in time.')
      }
      this.o.log?.warn({ provider: 'gemini', model, httpStatus, latencyMs, attempt, isFallback, code: 'UPSTREAM_UNAVAILABLE' }, 'gemini network error')
      throw new AppError('UPSTREAM_UNAVAILABLE', 'The AI service is unreachable.')
    }
  }
}

function parseRetryAfterMs(header: string | null): number | undefined {
  if (!header) return undefined
  const seconds = Number(header.trim())
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(MAX_RETRY_AFTER_MS, Math.round(seconds * 1000))
  }
  const dateMs = Date.parse(header)
  if (Number.isFinite(dateMs)) {
    return Math.min(MAX_RETRY_AFTER_MS, Math.max(0, dateMs - Date.now()))
  }
  return undefined
}

function isTransientRetryable(err: unknown): boolean {
  return err instanceof AppError && err.code === 'UPSTREAM_UNAVAILABLE' && err.retryable
}

function shouldTrySecondary(err: unknown): boolean {
  if (!(err instanceof AppError)) return false
  if (err.code === 'UPSTREAM_TIMEOUT') return true
  if (err.code === 'UPSTREAM_UNAVAILABLE') return err.retryable || err.message.includes('not found')
  return false
}

function geminiHttpError(status: number, retryAfterMs?: number): AppError {
  if (status === 400) return new AppError('UPSTREAM_UNAVAILABLE', 'The AI service rejected the request (check GEMINI_MODEL).', { retryable: false })
  if (status === 401 || status === 403) return new AppError('UPSTREAM_UNAVAILABLE', 'The AI service rejected the API key.', { retryable: false })
  if (status === 404) return new AppError('UPSTREAM_UNAVAILABLE', 'The configured Gemini model was not found (check GEMINI_MODEL).', { retryable: false })
  if (RETRYABLE_HTTP_STATUSES.has(status)) {
    const err = new AppError(
      'UPSTREAM_UNAVAILABLE',
      status === 429
        ? 'The AI service quota or rate limit was reached. Please retry shortly.'
        : `The AI service is temporarily unavailable (HTTP ${status}).`,
      { retryable: true },
    ) as AppError & { retryAfterMs?: number }
    if (retryAfterMs !== undefined) err.retryAfterMs = retryAfterMs
    return err
  }
  return new AppError('UPSTREAM_UNAVAILABLE', `The AI service failed (HTTP ${status}).`, { retryable: status >= 500 })
}
