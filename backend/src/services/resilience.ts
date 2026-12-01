import { AppError } from '../validation/http'
import type { LlmClient, LlmRequest, LlmResult } from './llm'

export type CircuitState = 'closed' | 'open' | 'half-open'

export interface CircuitBreakerOptions {
  failureThreshold?: number
  cooldownMs?: number
  now?: () => number
}

export class CircuitBreaker {
  private readonly threshold: number
  private readonly cooldownMs: number
  private readonly now: () => number
  private failures = 0
  private openedAt: number | null = null
  private halfOpenInFlight = false

  constructor(options: CircuitBreakerOptions = {}) {
    this.threshold = options.failureThreshold ?? 5
    this.cooldownMs = options.cooldownMs ?? 30_000
    this.now = options.now ?? Date.now
  }

  get state(): CircuitState {
    if (this.openedAt === null) return 'closed'
    if (this.now() - this.openedAt >= this.cooldownMs) return 'half-open'
    return 'open'
  }

  canAttempt(): boolean {
    const s = this.state
    if (s === 'closed') return true
    if (s === 'open') return false
    if (this.halfOpenInFlight) return false
    this.halfOpenInFlight = true
    return true
  }

  recordSuccess(): void {
    this.failures = 0
    this.openedAt = null
    this.halfOpenInFlight = false
  }

  recordFailure(err: unknown): void {
    this.halfOpenInFlight = false
    if (err instanceof AppError && err.code === 'BAD_REQUEST') return
    // Non-retryable credential/model errors trip immediately so we don't keep hammering invalid credentials.
    if (err instanceof AppError && !err.retryable && err.code === 'UPSTREAM_UNAVAILABLE') {
      this.failures = this.threshold
      this.openedAt = this.now()
      return
    }
    this.failures += 1
    if (this.failures >= this.threshold) {
      this.openedAt = this.now()
    }
  }
}

export class ConcurrencyLimiter {
  private active = 0
  private readonly maxConcurrent: number

  constructor(maxConcurrent = 8) {
    this.maxConcurrent = Math.max(1, maxConcurrent)
  }

  get inFlight(): number {
    return this.active
  }

  async run<T>(fn: () => Promise<T>): Promise<T> {
    if (this.active >= this.maxConcurrent) {
      throw new AppError('UPSTREAM_UNAVAILABLE', 'The AI service is busy handling other requests. Please retry shortly.', {
        retryable: true,
      })
    }
    this.active += 1
    try {
      return await fn()
    } finally {
      this.active -= 1
    }
  }
}

export interface HourlyBudgetOptions {
  maxRequestsPerHour: number
  maxTokensPerHour: number
  now?: () => number
}

interface Bucket {
  windowStart: number
  requests: number
  tokens: number
}

/**
 * Bounded global & guest usage budget to prevent runaway API spend.
 * Designed to be replaced/augmented by authenticated user quotas when auth middleware is added.
 */
export class HourlyBudget {
  private readonly maxRequests: number
  private readonly maxTokens: number
  private readonly now: () => number
  private readonly buckets = new Map<string, Bucket>()
  private globalBucket: Bucket

  constructor(options: HourlyBudgetOptions) {
    this.maxRequests = Math.max(1, options.maxRequestsPerHour)
    this.maxTokens = Math.max(256, options.maxTokensPerHour)
    this.now = options.now ?? Date.now
    this.globalBucket = { windowStart: this.now(), requests: 0, tokens: 0 }
  }

  private refresh(bucket: Bucket, now: number): Bucket {
    if (now - bucket.windowStart >= 3_600_000) {
      bucket.windowStart = now
      bucket.requests = 0
      bucket.tokens = 0
    }
    return bucket
  }

  checkAndConsume(subjectKey: string, estimatedTokens: number): void {
    const now = this.now()
    const g = this.refresh(this.globalBucket, now)
    if (g.requests + 1 > this.maxRequests || g.tokens + estimatedTokens > this.maxTokens) {
      throw new AppError('RATE_LIMITED', 'Hourly AI service capacity has been reached. Offline guidance remains available.', {
        retryable: true,
      })
    }

    // Per-guest cap is a fraction of global cap unless overridden
    const guestMaxReq = Math.max(10, Math.min(this.maxRequests, 60))
    const guestMaxTok = Math.max(2_000, Math.min(this.maxTokens, 40_000))
    let b = this.buckets.get(subjectKey)
    if (!b) {
      if (this.buckets.size > 5_000) this.buckets.clear()
      b = { windowStart: now, requests: 0, tokens: 0 }
      this.buckets.set(subjectKey, b)
    } else {
      this.refresh(b, now)
    }
    if (b.requests + 1 > guestMaxReq || b.tokens + estimatedTokens > guestMaxTok) {
      throw new AppError('RATE_LIMITED', 'You have reached the hourly question limit for guest sessions. Offline guidance remains available.', {
        retryable: true,
      })
    }

    g.requests += 1
    g.tokens += estimatedTokens
    b.requests += 1
    b.tokens += estimatedTokens
  }
}

export interface ProviderEntry {
  name: 'gemini' | 'bedrock'
  client: LlmClient
  breaker: CircuitBreaker
  limiter: ConcurrencyLimiter
}

/**
 * Explicit ordered provider selection with circuit breakers and concurrency limits.
 * Never calls unconfigured providers.
 */
export class ResilientProviderChain implements LlmClient {
  readonly modelId: string
  private readonly providers: readonly ProviderEntry[]

  constructor(providers: readonly ProviderEntry[]) {
    if (providers.length === 0) throw new Error('ResilientProviderChain requires at least one provider')
    this.providers = providers
    this.modelId = providers[0]!.client.modelId
  }

  async complete(req: LlmRequest): Promise<LlmResult> {
    let lastError: unknown
    for (let i = 0; i < this.providers.length; i++) {
      const entry = this.providers[i]!
      if (req.signal?.aborted) throw req.signal.reason ?? new AppError('UPSTREAM_TIMEOUT', 'Request cancelled.')
      if (!entry.breaker.canAttempt()) {
        lastError = new AppError('UPSTREAM_UNAVAILABLE', 'The AI provider circuit breaker is open.', { retryable: true })
        continue
      }
      try {
        const res = await entry.limiter.run(() => entry.client.complete(req))
        entry.breaker.recordSuccess()
        return {
          ...res,
          provider: entry.name,
          isFallbackProvider: i > 0,
        }
      } catch (err) {
        entry.breaker.recordFailure(err)
        lastError = err
        if (req.signal?.aborted) throw err
        // Do not fail over on client BAD_REQUEST
        if (err instanceof AppError && err.code === 'BAD_REQUEST') throw err
      }
    }
    throw lastError instanceof Error ? lastError : new AppError('UPSTREAM_UNAVAILABLE', 'All configured AI providers failed.')
  }
}
