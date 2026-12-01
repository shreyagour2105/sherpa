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

export interface GeminiOptions {
  apiKey: string
  model: string
  timeoutMs: number
  fetchImpl?: typeof fetch
}

export class GeminiLlm implements LlmClient {
  readonly modelId: string
  private readonly o: GeminiOptions
  private readonly fetchImpl: typeof fetch

  constructor(options: GeminiOptions) {
    const model = options.model.replace(/^models\//, '')
    this.o = { ...options, model }
    this.modelId = `gemini:${model}`
    this.fetchImpl = options.fetchImpl ?? fetch
  }

  async complete(req: LlmRequest): Promise<LlmResult> {
    const started = Date.now()
    const timeout = AbortSignal.timeout(req.timeoutMs ?? this.o.timeoutMs)
    const signal = req.signal ? AbortSignal.any([req.signal, timeout]) : timeout
    try {
      const res = await this.fetchImpl(`${BASE}/models/${encodeURIComponent(this.o.model)}:generateContent`, {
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
      if (!res.ok) throw geminiHttpError(res.status)
      const json = (await res.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[]
        promptFeedback?: { blockReason?: string }
      }
      if (json.promptFeedback?.blockReason) throw new AppError('BAD_REQUEST', 'The AI service declined this request.')
      const c = json.candidates?.[0]
      const text = (c?.content?.parts ?? []).map((p) => p.text ?? '').join('')
      return { text, stopReason: c?.finishReason === 'MAX_TOKENS' ? 'max_tokens' : c?.finishReason, latencyMs: Date.now() - started }
    } catch (e) {
      if (e instanceof AppError) throw e
      if (timeout.aborted || isAbortError(e)) throw new AppError('UPSTREAM_TIMEOUT', 'The AI service did not answer in time.')
      throw new AppError('UPSTREAM_UNAVAILABLE', 'The AI service is unreachable.')
    }
  }
}

function geminiHttpError(status: number): AppError {
  if (status === 400) return new AppError('UPSTREAM_UNAVAILABLE', 'The AI service rejected the request (check GEMINI_MODEL).', { retryable: false })
  if (status === 401 || status === 403) return new AppError('UPSTREAM_UNAVAILABLE', 'The AI service rejected the API key.', { retryable: false })
  if (status === 404) return new AppError('UPSTREAM_UNAVAILABLE', 'The configured Gemini model was not found (check GEMINI_MODEL).', { retryable: false })
  if (status === 429) return new AppError('UPSTREAM_UNAVAILABLE', 'The AI service quota or rate limit was reached. Please retry shortly.')
  return new AppError('UPSTREAM_UNAVAILABLE', `The AI service failed (HTTP ${status}).`)
}
