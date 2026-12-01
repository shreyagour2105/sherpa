import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { GeminiLlm } from '../src/services/gemini'
import { type LlmClient } from '../src/services/llm'
import { CircuitBreaker, ConcurrencyLimiter, HourlyBudget, ResilientProviderChain } from '../src/services/resilience'
import { AppError } from '../src/validation/http'
import { ctx, json, makeApp } from './helpers'

describe('Provider resilience, quotas, circuit breakers, and origins', () => {
  it('retries 502, 504, 429 with Retry-After and rejects malformed JSON or oversized responses', async () => {
    let calls = 0
    const impl = (async () => {
      calls++
      if (calls === 1) return new Response('{}', { status: 502 })
      if (calls === 2) return new Response('{}', { status: 429, headers: { 'retry-after': '0' } })
      return new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"answer":"ok"}' }] }, finishReason: 'STOP' }] }),
        { status: 200 },
      )
    }) as unknown as typeof fetch

    const llm = new GeminiLlm({ apiKey: 'k', model: 'gemini-3.1-flash-lite', timeoutMs: 2000, retryDelaysMs: [1, 1], fetchImpl: impl })
    const res = await llm.complete({ system: 'S', user: 'U', maxTokens: 64 })
    expect(calls).toBe(3)
    expect(res.provider).toBe('gemini')
    expect(res.text).toBe('{"answer":"ok"}')

    const malformed = new GeminiLlm({
      apiKey: 'k',
      model: 'gemini-3.1-flash-lite',
      timeoutMs: 1000,
      retryDelaysMs: [],
      fetchImpl: (async () => new Response('not-json', { status: 200 })) as unknown as typeof fetch,
    })
    await expect(malformed.complete({ system: 'S', user: 'U', maxTokens: 64 })).rejects.toMatchObject({
      code: 'UPSTREAM_UNAVAILABLE',
      retryable: true,
    })

    const oversized = new GeminiLlm({
      apiKey: 'k',
      model: 'gemini-3.1-flash-lite',
      timeoutMs: 1000,
      retryDelaysMs: [],
      fetchImpl: (async () => new Response('a'.repeat(300 * 1024), { status: 200 })) as unknown as typeof fetch,
    })
    await expect(oversized.complete({ system: 'S', user: 'U', maxTokens: 64 })).rejects.toMatchObject({
      code: 'UPSTREAM_UNAVAILABLE',
      retryable: false,
    })
  })

  it('opens circuit breaker on repeated failures and recovers in half-open state', async () => {
    let now = 1_000
    const cb = new CircuitBreaker({ failureThreshold: 2, cooldownMs: 5_000, now: () => now })
    expect(cb.state).toBe('closed')
    expect(cb.canAttempt()).toBe(true)
    cb.recordFailure(new AppError('UPSTREAM_UNAVAILABLE', 'down', { retryable: true }))
    expect(cb.state).toBe('closed')
    cb.recordFailure(new AppError('UPSTREAM_UNAVAILABLE', 'down', { retryable: true }))
    expect(cb.state).toBe('open')
    expect(cb.canAttempt()).toBe(false)

    now += 5_001
    expect(cb.state).toBe('half-open')
    expect(cb.canAttempt()).toBe(true)
    expect(cb.canAttempt()).toBe(false) // single probe at a time
    cb.recordSuccess()
    expect(cb.state).toBe('closed')
  })

  it('trips circuit breaker immediately on invalid credentials (non-retryable auth failure)', () => {
    const cb = new CircuitBreaker({ failureThreshold: 5, cooldownMs: 30_000 })
    cb.recordFailure(new AppError('UPSTREAM_UNAVAILABLE', 'bad key', { retryable: false }))
    expect(cb.state).toBe('open')
  })

  it('enforces concurrency limits and hourly global/guest budgets', async () => {
    const limiter = new ConcurrencyLimiter(1)
    let release!: () => void
    const p1 = limiter.run(() => new Promise<string>((r) => (release = () => r('done'))))
    await expect(limiter.run(async () => 'second')).rejects.toMatchObject({ code: 'UPSTREAM_UNAVAILABLE', retryable: true })
    release()
    await expect(p1).resolves.toBe('done')

    const budget = new HourlyBudget({ maxRequestsPerHour: 20, maxTokensPerHour: 1_000 })
    budget.checkAndConsume('guest:1.2.3.4', 600)
    expect(() => budget.checkAndConsume('guest:1.2.3.4', 600)).toThrowError(/capacity/i)
  })

  it('fails over across explicit ordered providers and distinguishes live vs fallback_provider vs offline origins', async () => {
    const primary: LlmClient = {
      modelId: 'gemini:gemini-3.1-flash-lite',
      complete: async () => {
        throw new AppError('UPSTREAM_UNAVAILABLE', 'primary down', { retryable: true })
      },
    }
    const secondary: LlmClient = {
      modelId: 'bedrock-claude',
      complete: async () => ({ text: json({ answer: 'Answered by fallback provider.' }), latencyMs: 10 }),
    }
    const chain = new ResilientProviderChain([
      { name: 'gemini', client: primary, breaker: new CircuitBreaker(), limiter: new ConcurrencyLimiter(4) },
      { name: 'bedrock', client: secondary, breaker: new CircuitBreaker(), limiter: new ConcurrencyLimiter(4) },
    ])

    const { app } = await makeApp({ llm: chain })
    const res = await request(app).post('/api/tutor/ask').send({ question: 'Why is my sketch invalid?', context: ctx() })
    expect(res.status).toBe(200)
    expect(res.body.source).toBe('live')
    expect(res.body.origin).toBe('fallback_provider')
  })

  it('labels offline answers vs temporary unavailability clearly', async () => {
    const failingLlm: LlmClient = {
      modelId: 'gemini:gemini-3.1-flash-lite',
      complete: async () => {
        throw new AppError('UPSTREAM_UNAVAILABLE', 'outage', { retryable: true })
      },
    }
    const { app } = await makeApp({ llm: failingLlm })

    const mathRes = await request(app).post('/api/tutor/ask').send({ question: 'What is 2+3?', context: ctx() })
    expect(mathRes.status).toBe(200)
    expect(mathRes.body.source).toBe('fallback')
    expect(mathRes.body.origin).toBe('offline_reviewed')
    expect(mathRes.body.answer).toContain('5')

    const unknownRes = await request(app).post('/api/tutor/ask').send({ question: 'What is the capital of Atlantis in 2099?', context: ctx() })
    expect(unknownRes.status).toBe(200)
    expect(unknownRes.body.source).toBe('fallback')
    expect(unknownRes.body.origin).toBe('unavailable_fallback')
  })
})
