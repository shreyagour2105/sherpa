import type { AiFallbackCategory, AiStatus } from '@sherpa/shared'
import { AppError } from '../validation/http'

/**
 * Reliability primitives for AI provider calls. One place decides how long a learner's question may
 * take (Budget), whether a model is worth calling right now (CircuitBreaker), how much we spend
 * (UsageGuard) and what the server reports about it (AiDiagnostics). Retries happen in exactly one
 * layer — the provider client — and always inside the request's Budget.
 */

/** A hard deadline shared by every attempt that serves one learner request. */
export class Budget {
  readonly deadlineAt: number
  private readonly now: () => number
  constructor(totalMs: number, now: () => number = Date.now) {
    this.now = now
    this.deadlineAt = now() + totalMs
  }
  remaining(): number {
    return Math.max(0, this.deadlineAt - this.now())
  }
  /** Timeout for the next attempt: never longer than the per-call cap or what is left. */
  attemptTimeout(perCallCapMs: number): number {
    return Math.min(perCallCapMs, this.remaining())
  }
}

/** Parses Retry-After (delta-seconds or HTTP-date) into milliseconds; null when absent or invalid. */
export function parseRetryAfter(header: string | null | undefined, now: number = Date.now()): number | null {
  if (!header) return null
  const s = header.trim()
  if (/^\d+$/.test(s)) return Math.min(Number(s), 3600) * 1000
  const at = Date.parse(s)
  if (Number.isNaN(at)) return null
  return Math.max(0, Math.min(at - now, 3_600_000))
}

/** Full jitter exponential backoff: random(0, min(cap, base·2^n)), never below a small floor. */
export function backoffMs(attempt: number, baseMs = 400, capMs = 4000, random: () => number = Math.random): number {
  const ceiling = Math.min(capMs, baseMs * 2 ** Math.max(0, attempt - 1))
  return Math.max(100, Math.floor(random() * ceiling))
}

export type CircuitState = 'closed' | 'open' | 'half_open'

/**
 * Per-model circuit breaker. After `threshold` consecutive retryable failures the circuit opens for
 * `openMs` (or the provider's Retry-After, if longer); then one probe request is allowed through.
 * Auth/config failures open it immediately — retrying a bad key only burns quota.
 */
export class CircuitBreaker {
  private failures = 0
  private openUntil = 0
  private probing = false
  private readonly threshold: number
  private readonly openMs: number
  private readonly now: () => number

  constructor(o: { threshold?: number; openMs?: number; now?: () => number } = {}) {
    this.threshold = o.threshold ?? 4
    this.openMs = o.openMs ?? 30_000
    this.now = o.now ?? Date.now
  }

  state(): CircuitState {
    if (this.openUntil === 0) return 'closed'
    return this.now() < this.openUntil ? 'open' : 'half_open'
  }
  retryInMs(): number {
    return Math.max(0, this.openUntil - this.now())
  }
  /** Whether a call may go out now. In half-open, only one probe at a time. */
  allow(): boolean {
    const st = this.state()
    if (st === 'closed') return true
    if (st === 'open') return false
    if (this.probing) return false
    this.probing = true
    return true
  }
  success(): void {
    this.failures = 0
    this.openUntil = 0
    this.probing = false
  }
  failure(o: { hard?: boolean; retryAfterMs?: number } = {}): void {
    this.probing = false
    this.failures++
    if (o.hard || this.failures >= this.threshold || this.state() === 'half_open') {
      this.openUntil = this.now() + Math.max(this.openMs, o.retryAfterMs ?? 0)
    }
  }
}

/** Spending safeguard: caps AI calls per minute and per UTC day across the whole server. */
export class UsageGuard {
  private minuteStart = 0
  private minuteCount = 0
  private day = ''
  private dayCount = 0
  private readonly perMinute: number
  private readonly perDay: number
  private readonly now: () => number
  constructor(o: { perMinute: number; perDay: number; now?: () => number }) {
    this.perMinute = o.perMinute
    this.perDay = o.perDay
    this.now = o.now ?? Date.now
  }
  /** Reserves one provider call; false when a cap is reached. */
  take(): boolean {
    const t = this.now()
    const day = new Date(t).toISOString().slice(0, 10)
    if (day !== this.day) {
      this.day = day
      this.dayCount = 0
    }
    if (t - this.minuteStart >= 60_000) {
      this.minuteStart = t
      this.minuteCount = 0
    }
    if (this.minuteCount >= this.perMinute || this.dayCount >= this.perDay) return false
    this.minuteCount++
    this.dayCount++
    return true
  }
}

export interface FailureRecord {
  category: AiFallbackCategory
  at: number
  httpStatus?: number
}

/** What /api/health reports about AI. Counts and timestamps only. */
export class AiDiagnostics {
  provider: AiStatus['provider'] = 'none'
  primaryModel?: string
  secondaryModel?: string
  lastSuccessAt?: number
  lastFailure?: FailureRecord
  breaker?: CircuitBreaker
  recentFailures = 0

  recordSuccess(now = Date.now()) {
    this.lastSuccessAt = now
    this.recentFailures = 0
  }
  recordFailure(f: FailureRecord) {
    this.lastFailure = f
    this.recentFailures++
  }
  snapshot(configured: boolean): AiStatus {
    if (!configured || this.provider === 'none') return { provider: this.provider, status: 'not_configured' }
    const circuit = this.breaker?.state() ?? 'closed'
    const status: AiStatus['status'] =
      circuit === 'open' ? 'offline' : this.recentFailures > 0 && (!this.lastSuccessAt || (this.lastFailure?.at ?? 0) > this.lastSuccessAt) ? 'degraded' : 'online'
    const iso = (t?: number) => (t ? new Date(t).toISOString() : undefined)
    return {
      provider: this.provider,
      status,
      primaryModel: this.primaryModel,
      secondaryModel: this.secondaryModel,
      circuit,
      retryInSeconds: circuit === 'open' ? Math.ceil((this.breaker?.retryInMs() ?? 0) / 1000) : undefined,
      lastSuccessAt: iso(this.lastSuccessAt),
      lastFailure: this.lastFailure ? { category: this.lastFailure.category, at: iso(this.lastFailure.at)!, httpStatus: this.lastFailure.httpStatus } : undefined,
    }
  }
}

/** Category of any error thrown while serving an AI request. */
export function categoryOf(e: unknown): AiFallbackCategory {
  if (e instanceof AppError) {
    if (e.ai) return e.ai.category
    if (e.code === 'UPSTREAM_TIMEOUT') return 'timeout'
    if (e.code === 'INCOMPATIBLE_LESSON') return 'invalid_output'
    if (e.code === 'RATE_LIMITED') return 'rate_limited'
  }
  return 'provider_unavailable'
}

/** Learner-facing explanation for each category: what happened and what to do. */
export const NOTICE_TEXT: Record<AiFallbackCategory, { message: string; retryable: boolean }> = {
  not_configured: { message: 'Live AI isn’t set up on this server, so Ecto is using reviewed offline guidance.', retryable: false },
  provider_unavailable: { message: 'The AI service is temporarily unavailable. Your question and progress are safe — try again in a moment.', retryable: true },
  rate_limited: { message: 'The AI service is receiving too many requests right now. Your work is safe — try again shortly.', retryable: true },
  auth_config: { message: 'The AI service rejected this server’s configuration (key or permissions). Retrying won’t help until it’s fixed.', retryable: false },
  model_unavailable: { message: 'The configured AI model isn’t available. The server’s model setting needs updating.', retryable: false },
  timeout: { message: 'The AI service took too long to answer. Your question is saved — try again.', retryable: true },
  invalid_output: { message: 'The AI gave an answer that failed Sherpa’s checks, so it wasn’t shown. Try asking again or rephrasing.', retryable: true },
  blocked: { message: 'The AI service declined to answer this question. Try rephrasing it.', retryable: false },
  circuit_open: { message: 'The AI service failed several times in a row, so Sherpa is pausing requests briefly to let it recover.', retryable: true },
  budget_exhausted: { message: 'This server has reached its AI usage limit for now. Reviewed offline guidance is still available.', retryable: false },
  network: { message: 'The server couldn’t reach the AI service. Check the connection and try again.', retryable: true },
}
