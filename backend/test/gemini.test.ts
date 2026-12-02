import { describe, expect, it } from 'vitest'
import { buildDeps } from '../src/app'
import { loadConfig } from '../src/config'
import { AiDiagnostics, Budget, UsageGuard } from '../src/services/aiReliability'
import { GeminiLlm, type GeminiOptions } from '../src/services/gemini'

/**
 * Gemini client reliability. The network and the clock are fakes, so every test asserts exactly
 * how many requests were made and how long the client chose to wait. Nothing here proves a live
 * Gemini call works — that is what `npm run check:ecto-live -w backend` is for.
 */
type Script = { status: number; body?: unknown; headers?: Record<string, string> } | 'hang' | 'network'
const ok = (text = '{"answer":"5"}') => ({ status: 200, body: { candidates: [{ content: { parts: [{ text }] }, finishReason: 'STOP' }] } })

function harness(script: Script[], extra: Partial<GeminiOptions> = {}) {
  let t = 1_000_000
  const calls: { model: string; init: RequestInit }[] = []
  const sleeps: number[] = []
  const fetchImpl = (async (url: string, init: RequestInit) => {
    calls.push({ model: decodeURIComponent(url.split('/models/')[1]!.split(':')[0]!), init })
    const next = script.shift() ?? { status: 500 }
    if (next === 'network') throw new TypeError('fetch failed')
    if (next === 'hang') {
      return await new Promise<Response>((_, reject) => init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))))
    }
    return new Response(JSON.stringify(next.body ?? {}), { status: next.status, headers: next.headers })
  }) as unknown as typeof fetch
  const llm = new GeminiLlm({
    apiKey: 'test-key-123',
    model: 'models/gemini-primary',
    timeoutMs: 1000,
    fetchImpl,
    now: () => t,
    sleep: async (ms) => {
      sleeps.push(ms)
      t += ms
    },
    random: () => 0.5,
    ...extra,
  })
  return { llm, calls, sleeps, advance: (ms: number) => (t += ms), clock: () => t }
}
const req = (budget?: Budget) => ({ system: 'SYS', user: 'USER', maxTokens: 50, budget })

describe('Gemini client', () => {
  it('sends system + user prompt, keeps the key out of the URL, and returns text', async () => {
    const h = harness([ok('{"answer":"hi"}')])
    const r = await h.llm.complete(req())
    expect(r.text).toBe('{"answer":"hi"}')
    expect(r.model).toBe('gemini-primary')
    expect(JSON.stringify(h.calls[0]!.init)).toContain('SYS')
    expect(h.calls[0]!.model).toBe('gemini-primary')
    expect((h.calls[0]!.init.headers as Record<string, string>)['x-goog-api-key']).toBe('test-key-123')
    const body = JSON.parse(String(h.calls[0]!.init.body))
    expect(body.systemInstruction.parts[0].text).toBe('SYS')
    expect(body.contents[0].parts[0].text).toBe('USER')
    expect(body.generationConfig.maxOutputTokens).toBeGreaterThanOrEqual(2048)
    expect(h.llm.modelId).toBe('gemini:gemini-primary')
  })

  it('is used only when LLM_PROVIDER=gemini is set, and never reported as Bedrock', async () => {
    const off = await buildDeps(loadConfig({ NODE_ENV: 'test', GEMINI_API_KEY: 'k' }))
    expect(off.llm).toBeUndefined()
    const on = await buildDeps(loadConfig({ NODE_ENV: 'test', LLM_PROVIDER: 'gemini', GEMINI_API_KEY: 'k', GEMINI_MODEL: 'gemini-x' }))
    expect(on.llm?.modelId).toBe('gemini:gemini-x')
    expect(on.config.integrations.bedrock).toBe(false)
    const both = await buildDeps(loadConfig({ NODE_ENV: 'test', AWS_REGION: 'ap-south-1', BEDROCK_MODEL_ID: 'x', GEMINI_API_KEY: 'k' }))
    expect(both.llm?.modelId).toBe('x') // Bedrock wins unless gemini is chosen explicitly
    const geminiMissingKey = await buildDeps(loadConfig({ NODE_ENV: 'test', LLM_PROVIDER: 'gemini', AWS_REGION: 'ap-south-1', BEDROCK_MODEL_ID: 'x' }))
    expect(geminiMissingKey.llm).toBeUndefined() // never silently falls back to Bedrock
  })

  it('retries a transient HTTP 503 once with backoff, then succeeds', async () => {
    const h = harness([{ status: 503 }, ok()])
    expect((await h.llm.complete(req())).text).toBe('{"answer":"5"}')
    expect(h.calls).toHaveLength(2)
    expect(h.sleeps).toHaveLength(1)
    expect(h.sleeps[0]).toBeGreaterThanOrEqual(100)
  })

  it('moves to the configured secondary model on 503 when retrying the primary would not help', async () => {
    const h = harness([{ status: 503 }, { status: 503 }, ok()], { fallbackModel: 'gemini-secondary' })
    await h.llm.complete(req())
    expect(h.calls.map((c) => c.model)).toEqual(['gemini-primary', 'gemini-primary', 'gemini-secondary'])
  })

  it('never makes more than maxAttempts requests, across both models', async () => {
    const h = harness([{ status: 503 }, { status: 503 }, { status: 503 }, { status: 503 }, { status: 503 }], { fallbackModel: 'gemini-secondary' })
    await expect(h.llm.complete(req())).rejects.toMatchObject({ ai: { category: 'provider_unavailable', httpStatus: 503 } })
    expect(h.calls).toHaveLength(3)
  })

  it('on HTTP 429 goes straight to the secondary model without waiting', async () => {
    const h = harness([{ status: 429, headers: { 'retry-after': '2' } }, ok()], { fallbackModel: 'gemini-secondary' })
    await h.llm.complete(req())
    expect(h.calls.map((c) => c.model)).toEqual(['gemini-primary', 'gemini-secondary'])
    expect(h.sleeps).toEqual([])
  })

  it('honours Retry-After when there is only one model and it fits the budget', async () => {
    const h = harness([{ status: 429, headers: { 'retry-after': '2' } }, ok()])
    await h.llm.complete(req(new Budget(10_000, () => h.clock())))
    expect(h.sleeps).toEqual([2000])
  })

  it('does not wait past the budget: a long Retry-After fails fast with the wait time attached', async () => {
    const h = harness([{ status: 429, headers: { 'retry-after': '30' } }])
    await expect(h.llm.complete(req(new Budget(8000, () => h.clock())))).rejects.toMatchObject({ ai: { category: 'rate_limited', retryAfterMs: 30_000 } })
    expect(h.calls).toHaveLength(1)
    expect(h.sleeps).toEqual([])
  })

  it('never retries a rejected key, and opens every model’s circuit', async () => {
    const h = harness([{ status: 401 }, ok()], { fallbackModel: 'gemini-secondary' })
    await expect(h.llm.complete(req())).rejects.toMatchObject({ retryable: false, ai: { category: 'auth_config' } })
    expect(h.calls).toHaveLength(1)
    expect([...h.llm.breakers.values()].map((b) => b.state())).toEqual(['open', 'open'])
  })

  it('treats a missing model (404) as model_unavailable and uses the secondary immediately', async () => {
    const h = harness([{ status: 404 }, ok()], { fallbackModel: 'gemini-secondary' })
    await h.llm.complete(req())
    expect(h.calls.map((c) => c.model)).toEqual(['gemini-primary', 'gemini-secondary'])
    expect(h.sleeps).toEqual([])
  })

  it('never retries blocked content or a bad request', async () => {
    const blocked = harness([{ status: 200, body: { promptFeedback: { blockReason: 'SAFETY' } } }, ok()])
    await expect(blocked.llm.complete(req())).rejects.toMatchObject({ ai: { category: 'blocked' } })
    expect(blocked.calls).toHaveLength(1)
    const bad = harness([{ status: 400 }, ok()])
    await expect(bad.llm.complete(req())).rejects.toMatchObject({ retryable: false })
    expect(bad.calls).toHaveLength(1)
  })

  it('reports truncated output so the validator can explain it', async () => {
    const h = harness([{ status: 200, body: { candidates: [{ content: { parts: [{ text: '{' }] }, finishReason: 'MAX_TOKENS' }] } }])
    expect((await h.llm.complete(req())).stopReason).toBe('max_tokens')
  })

  it('times out a hung request within the budget and does not start an attempt that cannot finish', async () => {
    const started = Date.now()
    const llm = new GeminiLlm({
      apiKey: 'k',
      model: 'm',
      timeoutMs: 300,
      fetchImpl: ((_: string, init: RequestInit) =>
        new Promise((_r, reject) => init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))))) as unknown as typeof fetch,
      sleep: async () => undefined,
    })
    await expect(llm.complete(req(new Budget(2200)))).rejects.toMatchObject({ code: 'UPSTREAM_TIMEOUT', ai: { category: 'timeout' } })
    expect(Date.now() - started).toBeLessThan(2000)
  })

  it('maps a network failure to the network category', async () => {
    const h = harness(['network', 'network', 'network'])
    await expect(h.llm.complete(req())).rejects.toMatchObject({ ai: { category: 'network' } })
  })

  it('stops immediately when the learner cancels during a backoff', async () => {
    const controller = new AbortController()
    const h = harness([{ status: 503 }, ok()], {
      sleep: async () => {
        controller.abort(new DOMException('cancelled', 'AbortError'))
        throw new DOMException('cancelled', 'AbortError')
      },
    })
    await expect(h.llm.complete({ ...req(), signal: controller.signal })).rejects.toBeDefined()
    expect(h.calls).toHaveLength(1)
  })

  it('opens the circuit after repeated failures, fails fast while open, then lets one probe through', async () => {
    const h = harness([{ status: 503 }, { status: 503 }, { status: 503 }, ok()], { breakerThreshold: 2, breakerOpenMs: 30_000, maxAttempts: 2 })
    await expect(h.llm.complete(req())).rejects.toBeDefined()
    expect(h.llm.breakers.get('gemini-primary')!.state()).toBe('open')
    const before = h.calls.length
    await expect(h.llm.complete(req())).rejects.toMatchObject({ ai: { category: 'circuit_open' } })
    expect(h.calls.length).toBe(before) // no request while open
    h.advance(31_000)
    expect(h.llm.breakers.get('gemini-primary')!.state()).toBe('half_open')
    h.calls.length = 0
    await expect(h.llm.complete(req())).rejects.toBeDefined() // the probe fails (503)…
    expect(h.calls).toHaveLength(1) // …and only one probe went out
    expect(h.llm.breakers.get('gemini-primary')!.state()).toBe('open')
    h.advance(31_000)
    expect((await h.llm.complete(req())).text).toBe('{"answer":"5"}')
    expect(h.llm.breakers.get('gemini-primary')!.state()).toBe('closed')
  })

  it('enforces the usage guard before spending a request', async () => {
    const h = harness([ok(), ok()], { usage: new UsageGuard({ perMinute: 1, perDay: 100 }) })
    await h.llm.complete(req())
    await expect(h.llm.complete(req())).rejects.toMatchObject({ retryable: false, ai: { category: 'budget_exhausted' } })
    expect(h.calls).toHaveLength(1)
  })

  it('keeps sanitised diagnostics: provider, models, status and last failure — never the key', async () => {
    const diagnostics = new AiDiagnostics()
    const h = harness([{ status: 503 }, { status: 503 }, { status: 503 }, ok()], { fallbackModel: 'gemini-secondary', diagnostics })
    await expect(h.llm.complete(req())).rejects.toBeDefined()
    const degraded = diagnostics.snapshot(true)
    expect(degraded).toMatchObject({ provider: 'gemini', status: 'degraded', primaryModel: 'gemini-primary', secondaryModel: 'gemini-secondary', lastFailure: { category: 'provider_unavailable', httpStatus: 503 } })
    expect(JSON.stringify(degraded)).not.toContain('test-key-123')
    await h.llm.complete(req())
    expect(diagnostics.snapshot(true).status).toBe('online')
  })
})
