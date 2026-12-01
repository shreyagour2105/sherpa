import type { Logger } from '../lib/logger'
import { AppError, isAbortError, type AiFailureMeta } from '../validation/http'
import { AiDiagnostics, Budget, CircuitBreaker, UsageGuard, backoffMs, categoryOf, parseRetryAfter } from './aiReliability'
import type { LlmClient, LlmRequest, LlmResult } from './llm'

/**
 * Google Gemini API client (AI Studio key), used when LLM_PROVIDER=gemini is set explicitly.
 *
 * Reliability rules (the only retry layer for Gemini calls):
 * - Every attempt for one learner request shares one Budget; nothing outlives the request deadline.
 * - At most `maxAttempts` HTTP calls per request across the primary and the explicitly configured
 *   secondary model. No other provider is ever called implicitly.
 * - Retry only transient failures (503/500/502/504, network errors, timeouts, 429). Honour
 *   Retry-After; if waiting would not fit the budget, move to the secondary model or stop.
 * - Never retry bad keys (401/403), bad requests (400) or blocked content.
 * - A circuit breaker per model stops hammering a failing model; a bad key opens all of them.
 */
const BASE = 'https://generativelanguage.googleapis.com/v1beta'
/** Don't start an attempt with less time than this left: it would only time out. */
const MIN_ATTEMPT_MS = 1500
const MAX_RESPONSE_BYTES = 256 * 1024

export interface GeminiOptions {
  apiKey: string
  model: string
  fallbackModel?: string
  /** Cap for one HTTP call. */
  timeoutMs: number
  log?: Logger
  fetchImpl?: typeof fetch
  /** Total HTTP calls allowed per request (default 3). */
  maxAttempts?: number
  breakerThreshold?: number
  breakerOpenMs?: number
  usage?: UsageGuard
  diagnostics?: AiDiagnostics
  now?: () => number
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>
  random?: () => number
  retryDelaysMs?: readonly number[]
}

export const normalizeModel = (m: string) => m.trim().replace(/^models\//, '')

function defaultSleep(ms: number, signal?: AbortSignal): Promise<void> {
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

const fail = (message: string, ai: AiFailureMeta, retryable: boolean, code: 'UPSTREAM_UNAVAILABLE' | 'UPSTREAM_TIMEOUT' | 'BAD_REQUEST' = 'UPSTREAM_UNAVAILABLE') =>
  new AppError(code, message, { retryable, ai })

export class GeminiLlm implements LlmClient {
  readonly modelId: string
  readonly primary: string
  readonly secondary?: string
  readonly breakers = new Map<string, CircuitBreaker>()
  private readonly o: GeminiOptions
  private readonly fetchImpl: typeof fetch
  private readonly sleep: (ms: number, signal?: AbortSignal) => Promise<void>
  private readonly now: () => number
  private readonly maxAttempts: number

  constructor(options: GeminiOptions) {
    this.o = options
    this.primary = normalizeModel(options.model)
    const fb = options.fallbackModel ? normalizeModel(options.fallbackModel) : undefined
    this.secondary = fb && fb !== this.primary ? fb : undefined
    this.modelId = `gemini:${this.primary}`
    this.fetchImpl = options.fetchImpl ?? fetch
    this.sleep = options.sleep ?? defaultSleep
    this.now = options.now ?? Date.now
    this.maxAttempts = Math.max(
      1,
      Math.min(options.maxAttempts ?? (options.retryDelaysMs ? 1 + options.retryDelaysMs.length : 3), 5),
    )
    for (const m of [this.primary, this.secondary].filter(Boolean) as string[]) {
      this.breakers.set(m, new CircuitBreaker({ threshold: options.breakerThreshold, openMs: options.breakerOpenMs, now: this.now }))
    }
    const d = options.diagnostics
    if (d) {
      d.provider = 'gemini'
      d.primaryModel = this.primary
      d.secondaryModel = this.secondary
      d.breaker = this.breakers.get(this.primary)
    }
  }

  async complete(req: LlmRequest): Promise<LlmResult> {
    const perCall = req.timeoutMs ?? this.o.timeoutMs
    // Callers normally pass the request's budget; without one, allow every attempt its full time.
    const budget = req.budget ?? new Budget(perCall * this.maxAttempts + 5000, this.now)
    const minAttempt = Math.min(MIN_ATTEMPT_MS, perCall)
    const models = [this.primary, this.secondary].filter(Boolean) as string[]
    const triesPerModel = new Map<string, number>()
    let modelIdx = 0
    let lastErr: AppError | undefined

    for (let attempt = 1; attempt <= this.maxAttempts; attempt++) {
      // Pick a model whose circuit allows a call.
      while (modelIdx < models.length && !this.breakers.get(models[modelIdx])!.allow()) modelIdx++
      if (modelIdx >= models.length) {
        throw lastErr ?? fail('The AI service is pausing after repeated failures.', { category: 'circuit_open' }, true)
      }
      const model = models[modelIdx]
      if (budget.remaining() < minAttempt) {
        throw lastErr ?? fail('The AI service did not answer in time.', { category: 'timeout' }, true, 'UPSTREAM_TIMEOUT')
      }
      if (this.o.usage && !this.o.usage.take()) {
        throw fail('The AI usage limit for this server has been reached.', { category: 'budget_exhausted' }, false)
      }
      triesPerModel.set(model, (triesPerModel.get(model) ?? 0) + 1)
      try {
        const result = await this.completeOnce(model, req, budget, attempt)
        this.breakers.get(model)!.success()
        this.o.diagnostics?.recordSuccess(this.now())
        return result
      } catch (e) {
        if (req.signal?.aborted) throw e // learner cancelled: stop immediately
        const err = e instanceof AppError ? e : fail('The AI service request failed.', { category: 'network' }, true)
        lastErr = err
        const cat = categoryOf(err)
        this.o.diagnostics?.recordFailure({ category: cat, at: this.now(), httpStatus: err.ai?.httpStatus })
        if (cat === 'auth_config') {
          // The key is shared by every model: open them all and stop.
          for (const b of this.breakers.values()) b.failure({ hard: true })
          throw err
        }
        if (cat === 'blocked' || (err.code === 'BAD_REQUEST' && cat !== 'model_unavailable')) throw err
        const breaker = this.breakers.get(model)!
        breaker.failure({ hard: cat === 'model_unavailable', retryAfterMs: err.ai?.retryAfterMs })
        if (!err.retryable && cat !== 'model_unavailable') throw err

        const hasNext = modelIdx + 1 < models.length
        const delayFallback = this.o.retryDelaysMs?.[attempt - 1]
        const wait = err.ai?.retryAfterMs ?? delayFallback ?? backoffMs(attempt, 400, 4000, this.o.random)
        const canRetrySame = cat !== 'model_unavailable' && (triesPerModel.get(model) ?? 0) < 2 && wait + minAttempt <= budget.remaining()
        // A model-level outage or quota (429) is best answered by the other model, without waiting.
        const preferNext = hasNext && (cat === 'model_unavailable' || cat === 'rate_limited' || !canRetrySame)
        if (preferNext) {
          this.o.log?.warn({ provider: 'gemini', from: model, to: models[modelIdx + 1], category: cat }, 'gemini switching to configured secondary model')
          modelIdx++
          continue
        }
        if (!canRetrySame) throw err
        this.o.log?.warn({ provider: 'gemini', model, attempt, delayMs: wait, category: cat }, 'gemini transient error; retrying')
        await this.sleep(wait, req.signal)
      }
    }
    throw lastErr ?? fail('The AI service is temporarily unavailable.', { category: 'provider_unavailable' }, true)
  }

  private async completeOnce(model: string, req: LlmRequest, budget: Budget, attempt: number): Promise<LlmResult> {
    const started = this.now()
    const timeout = AbortSignal.timeout(Math.max(1, budget.attemptTimeout(req.timeoutMs ?? this.o.timeoutMs)))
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
            // Floor: newer models spend part of the output budget on internal reasoning.
            maxOutputTokens: Math.max(req.maxTokens, 2048),
            temperature: req.temperature ?? 0.2,
            responseMimeType: 'application/json',
          },
        }),
      })
      httpStatus = res.status
      const latencyMs = this.now() - started
      if (!res.ok) {
        this.o.log?.warn({ provider: 'gemini', model, httpStatus, latencyMs, attempt }, 'gemini HTTP error')
        throw geminiHttpError(res.status, parseRetryAfter(res.headers.get('retry-after'), this.now()))
      }
      const rawText = await res.text()
      if (rawText.length > MAX_RESPONSE_BYTES) {
        throw fail('The AI service returned an oversized response.', { category: 'invalid_output', httpStatus }, false)
      }
      let json: {
        candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[]
        promptFeedback?: { blockReason?: string }
      }
      try {
        json = JSON.parse(rawText) as typeof json
      } catch {
        throw fail('The AI service returned malformed JSON.', { category: 'invalid_output', httpStatus }, true)
      }
      if (json.promptFeedback?.blockReason) {
        this.o.log?.warn({ provider: 'gemini', model, httpStatus, latencyMs, attempt, blockReason: json.promptFeedback.blockReason }, 'gemini blocked request')
        throw fail('The AI service declined this request.', { category: 'blocked', httpStatus }, false, 'BAD_REQUEST')
      }
      const c = json.candidates?.[0]
      if (c?.finishReason === 'SAFETY' || c?.finishReason === 'PROHIBITED_CONTENT') {
        throw fail('The AI service declined this request.', { category: 'blocked', httpStatus }, false, 'BAD_REQUEST')
      }
      const finishReason = c?.finishReason === 'MAX_TOKENS' ? 'max_tokens' : c?.finishReason
      const text = (c?.content?.parts ?? []).map((p) => p.text ?? '').join('')
      const isFallback = model !== this.primary
      this.o.log?.info({ provider: 'gemini', model, httpStatus, latencyMs, finishReason: finishReason ?? 'unknown', attempt, isFallback }, 'gemini inference ok')
      return { text, stopReason: finishReason, latencyMs, model, provider: 'gemini', isFallbackProvider: isFallback }
    } catch (e) {
      if (e instanceof AppError) throw e
      const latencyMs = this.now() - started
      if (req.signal?.aborted) throw e
      if (timeout.aborted || isAbortError(e)) {
        this.o.log?.warn({ provider: 'gemini', model, httpStatus, latencyMs, attempt, category: 'timeout' }, 'gemini request timed out')
        throw fail('The AI service did not answer in time.', { category: 'timeout' }, true, 'UPSTREAM_TIMEOUT')
      }
      this.o.log?.warn({ provider: 'gemini', model, latencyMs, attempt, category: 'network' }, 'gemini network error')
      throw fail('The AI service is unreachable.', { category: 'network' }, true)
    }
  }
}

export function geminiHttpError(status: number, retryAfterMs: number | null = null): AppError {
  const ra = retryAfterMs ?? undefined
  if (status === 401 || status === 403) return fail('The AI service rejected the API key or its permissions.', { category: 'auth_config', httpStatus: status }, false)
  if (status === 404) return fail('The configured Gemini model was not found.', { category: 'model_unavailable', httpStatus: status }, false)
  if (status === 400) return fail('The AI service rejected the request.', { category: 'invalid_output', httpStatus: status }, false, 'BAD_REQUEST')
  if (status === 429) return fail('The AI service rate limit or quota was reached.', { category: 'rate_limited', httpStatus: status, retryAfterMs: ra }, true)
  if (status === 500 || status === 502 || status === 503 || status === 504)
    return fail(`The AI service is temporarily unavailable (HTTP ${status}).`, { category: 'provider_unavailable', httpStatus: status, retryAfterMs: ra }, true)
  return fail(`The AI service failed (HTTP ${status}).`, { category: 'provider_unavailable', httpStatus: status }, status >= 500)
}
