import { BedrockRuntimeClient, ConverseCommand } from '@aws-sdk/client-bedrock-runtime'
import type { ZodType } from 'zod'
import { extractJsonObject } from '../lib/text'
import { AppError, isAbortError } from '../validation/http'
import { AiDiagnostics, Budget, CircuitBreaker, UsageGuard, categoryOf } from './aiReliability'

export interface LlmRequest {
  system: string
  user: string
  maxTokens: number
  temperature?: number
  signal?: AbortSignal
  /** Per-call override of the client's default timeout. */
  timeoutMs?: number
  /** Shared deadline for every attempt serving one learner request. */
  budget?: Budget
}

export interface LlmResult {
  text: string
  stopReason?: string
  latencyMs: number
  /** Model that actually answered (primary or configured secondary). */
  model?: string
  provider?: 'gemini' | 'bedrock'
  isFallbackProvider?: boolean
}

/** Narrow interface so routes and tests never depend on the AWS SDK directly. */
export interface LlmClient {
  readonly modelId: string
  complete(req: LlmRequest): Promise<LlmResult>
}

/**
 * AWS Bedrock via the Converse API. Credentials come from the default AWS provider chain.
 * The SDK's own retries are off (maxAttempts 1) so retries live in one place; Bedrock gets one
 * attempt within the request budget, guarded by a circuit breaker and the usage guard.
 */
export class BedrockLlm implements LlmClient {
  readonly modelId: string
  readonly breaker = new CircuitBreaker()
  private readonly client: BedrockRuntimeClient
  private readonly timeoutMs: number
  private readonly usage?: UsageGuard
  private readonly diagnostics?: AiDiagnostics

  constructor(region: string, modelId: string, timeoutMs: number, extras: { usage?: UsageGuard; diagnostics?: AiDiagnostics } = {}) {
    this.modelId = modelId
    this.timeoutMs = timeoutMs
    this.usage = extras.usage
    this.diagnostics = extras.diagnostics
    this.client = new BedrockRuntimeClient({ region, maxAttempts: 1 })
    if (this.diagnostics) {
      this.diagnostics.provider = 'bedrock'
      this.diagnostics.primaryModel = modelId
      this.diagnostics.breaker = this.breaker
    }
  }

  async complete(req: LlmRequest): Promise<LlmResult> {
    const budget = req.budget ?? new Budget(req.timeoutMs ?? this.timeoutMs)
    if (!this.breaker.allow()) throw new AppError('UPSTREAM_UNAVAILABLE', 'The AI service is pausing after repeated failures.', { ai: { category: 'circuit_open' } })
    if (this.usage && !this.usage.take()) throw new AppError('UPSTREAM_UNAVAILABLE', 'The AI usage limit for this server has been reached.', { retryable: false, ai: { category: 'budget_exhausted' } })
    const started = Date.now()
    const timeout = AbortSignal.timeout(Math.max(1, budget.attemptTimeout(req.timeoutMs ?? this.timeoutMs)))
    const signal = req.signal ? AbortSignal.any([req.signal, timeout]) : timeout
    try {
      const out = await this.client.send(
        new ConverseCommand({
          modelId: this.modelId,
          system: [{ text: req.system }],
          messages: [{ role: 'user', content: [{ text: req.user }] }],
          inferenceConfig: { maxTokens: req.maxTokens, temperature: req.temperature ?? 0.2 },
        }),
        { abortSignal: signal },
      )
      const text = (out.output?.message?.content ?? [])
        .map((c) => ('text' in c && typeof c.text === 'string' ? c.text : ''))
        .join('')
      this.breaker.success()
      this.diagnostics?.recordSuccess()
      return { text, stopReason: out.stopReason, latencyMs: Date.now() - started, model: this.modelId }
    } catch (e) {
      if (req.signal?.aborted) throw e
      const err = mapBedrockError(e, timeout.aborted)
      const cat = categoryOf(err)
      this.breaker.failure({ hard: cat === 'auth_config' || cat === 'model_unavailable' })
      this.diagnostics?.recordFailure({ category: cat, at: Date.now() })
      throw err
    }
  }
}

/** Converts AWS SDK errors into safe messages (never echoes ARNs, account ids or keys). */
export function mapBedrockError(e: unknown, timedOut = false): AppError {
  if (e instanceof AppError) return e
  if (timedOut || isAbortError(e)) return new AppError('UPSTREAM_TIMEOUT', 'The AI service did not answer in time.', { ai: { category: 'timeout' } })
  const name = (e as { name?: string })?.name ?? ''
  switch (name) {
    case 'AccessDeniedException':
      return new AppError('UPSTREAM_UNAVAILABLE', 'The AI service denied access (check IAM permissions and Bedrock model access).', { retryable: false, ai: { category: 'auth_config' } })
    case 'ResourceNotFoundException':
    case 'ValidationException':
      return new AppError('UPSTREAM_UNAVAILABLE', 'The AI model is not available with the configured model id and region.', { retryable: false, ai: { category: 'model_unavailable' } })
    case 'ThrottlingException':
    case 'ServiceQuotaExceededException':
      return new AppError('UPSTREAM_UNAVAILABLE', 'The AI service is busy. Please retry shortly.', { ai: { category: 'rate_limited' } })
    case 'CredentialsProviderError':
    case 'UnrecognizedClientException':
    case 'ExpiredTokenException':
      return new AppError('UPSTREAM_UNAVAILABLE', 'AI service credentials are missing or expired.', { retryable: false, ai: { category: 'auth_config' } })
    default:
      return new AppError('UPSTREAM_UNAVAILABLE', 'The AI service request failed.', { ai: { category: 'provider_unavailable' } })
  }
}

type Issue = { path: string; message: string }

export interface StructuredOptions<T> {
  llm: LlmClient
  system: string
  user: string
  schema: ZodType<T>
  /** Extra semantic checks (e.g. simulator capability registry). Empty array = OK. */
  check?: (value: T) => Issue[]
  maxTokens: number
  temperature?: number
  signal?: AbortSignal
  timeoutMs?: number
  budget?: Budget
}

/** A validation retry is only worth starting with at least this much of the budget left. */
const MIN_VALIDATION_RETRY_MS = 4000

/**
 * Calls the model, parses JSON and validates it with Zod plus semantic checks.
 * At most ONE controlled retry (feeding back the validation errors), and only if the request
 * budget still has room — provider-level retries are the provider client's job, not this one's.
 */
export async function generateStructured<T>(
  o: StructuredOptions<T>,
): Promise<{ value: T; attempts: number; latencyMs: number; provider?: 'gemini' | 'bedrock'; isFallbackProvider?: boolean }> {
  let user = o.user
  let lastIssues: Issue[] = []
  let latency = 0
  for (let attempt = 1; attempt <= 2; attempt++) {
    if (attempt === 2 && o.budget && o.budget.remaining() < MIN_VALIDATION_RETRY_MS) break
    const res = await o.llm.complete({ system: o.system, user, maxTokens: o.maxTokens, temperature: o.temperature, signal: o.signal, timeoutMs: o.timeoutMs, budget: o.budget })
    latency += res.latencyMs
    let issues: Issue[]
    let value: T | undefined
    try {
      const parsed = o.schema.safeParse(extractJsonObject(res.text))
      if (parsed.success) {
        value = parsed.data
        issues = o.check ? o.check(parsed.data) : []
      } else {
        issues = parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }))
      }
    } catch (e) {
      issues = [{ path: '(output)', message: res.stopReason === 'max_tokens' ? 'Output was cut off (too long)' : (e as Error).message }]
    }
    if (value !== undefined && issues.length === 0) {
      return { value, attempts: attempt, latencyMs: latency, provider: res.provider, isFallbackProvider: res.isFallbackProvider }
    }
    lastIssues = issues
    user =
      `${o.user}\n\nYour previous reply was rejected by the validator. Fix ONLY these problems and reply with the complete corrected JSON object, nothing else:\n` +
      issues
        .slice(0, 15)
        .map((i) => `- ${i.path}: ${i.message}`)
        .join('\n')
  }
  throw new AppError('INCOMPATIBLE_LESSON', 'The AI produced output that failed validation.', {
    details: lastIssues.map((i) => ({ path: i.path.slice(0, 200), message: i.message.slice(0, 300) })),
    retryable: true,
    ai: { category: 'invalid_output' },
  })
}
