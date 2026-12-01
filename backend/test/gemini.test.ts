import { describe, expect, it } from 'vitest'
import { buildDeps } from '../src/app'
import { loadConfig } from '../src/config'
import { GeminiLlm } from '../src/services/gemini'

function fake(status: number, body: unknown) {
  const calls: { url: string; init: RequestInit }[] = []
  const impl = (async (url: string, init: RequestInit) => {
    calls.push({ url, init })
    return new Response(JSON.stringify(body), { status })
  }) as unknown as typeof fetch
  return { impl, calls }
}

describe('Gemini backup provider', () => {
  it('sends system + user prompt, keeps the key out of the URL, and returns text', async () => {
    const f = fake(200, { candidates: [{ content: { parts: [{ text: '{"answer":"hi"}' }] }, finishReason: 'STOP' }] })
    const llm = new GeminiLlm({ apiKey: 'test-key-123', model: 'models/gemini-test', timeoutMs: 1000, fetchImpl: f.impl })
    const r = await llm.complete({ system: 'SYS', user: 'USER', maxTokens: 50 })
    expect(r.text).toBe('{"answer":"hi"}')
    expect(f.calls[0]!.url).not.toContain('test-key-123')
    expect(f.calls[0]!.url).toContain('/models/gemini-test:generateContent')
    expect((f.calls[0]!.init.headers as Record<string, string>)['x-goog-api-key']).toBe('test-key-123')
    const body = JSON.parse(String(f.calls[0]!.init.body))
    expect(body.systemInstruction.parts[0].text).toBe('SYS')
    expect(body.contents[0].parts[0].text).toBe('USER')
    expect(body.generationConfig.maxOutputTokens).toBeGreaterThanOrEqual(2048)
    expect(llm.modelId).toBe('gemini:gemini-test')
  })

  it('maps errors to safe messages and reports truncation', async () => {
    await expect(new GeminiLlm({ apiKey: 'k', model: 'm', timeoutMs: 1000, fetchImpl: fake(403, {}).impl }).complete({ system: '', user: '', maxTokens: 1 })).rejects.toMatchObject({ code: 'UPSTREAM_UNAVAILABLE', retryable: false })
    await expect(new GeminiLlm({ apiKey: 'k', model: 'm', timeoutMs: 1000, fetchImpl: fake(429, {}).impl }).complete({ system: '', user: '', maxTokens: 1 })).rejects.toMatchObject({ retryable: true })
    const cut = new GeminiLlm({ apiKey: 'k', model: 'm', timeoutMs: 1000, fetchImpl: fake(200, { candidates: [{ content: { parts: [{ text: '{' }] }, finishReason: 'MAX_TOKENS' }] }).impl })
    expect((await cut.complete({ system: '', user: '', maxTokens: 1 })).stopReason).toBe('max_tokens')
  })

  it('is used only when LLM_PROVIDER=gemini is set, and never reported as Bedrock', async () => {
    const off = await buildDeps(loadConfig({ NODE_ENV: 'test', GEMINI_API_KEY: 'k' }))
    expect(off.llm).toBeUndefined()
    const on = await buildDeps(loadConfig({ NODE_ENV: 'test', LLM_PROVIDER: 'gemini', GEMINI_API_KEY: 'k', GEMINI_MODEL: 'gemini-x' }))
    expect(on.llm?.modelId).toBe('gemini:gemini-x')
    expect(on.config.integrations.bedrock).toBe(false)
    const both = await buildDeps(loadConfig({ NODE_ENV: 'test', AWS_REGION: 'ap-south-1', BEDROCK_MODEL_ID: 'x', GEMINI_API_KEY: 'k' }))
    expect(both.llm?.modelId).toBe('x') // Bedrock wins unless gemini is chosen explicitly
    const geminiExplicit = await buildDeps(
      loadConfig({ NODE_ENV: 'test', LLM_PROVIDER: 'Gemini', AWS_REGION: 'ap-south-1', BEDROCK_MODEL_ID: 'x', GEMINI_API_KEY: 'k', GEMINI_MODEL: 'gemini-3.1-flash-lite' }),
    )
    expect(geminiExplicit.llm?.modelId).toBe('gemini:gemini-3.1-flash-lite')
    const geminiMissingKey = await buildDeps(
      loadConfig({ NODE_ENV: 'test', LLM_PROVIDER: 'gemini', AWS_REGION: 'ap-south-1', BEDROCK_MODEL_ID: 'x' }),
    )
    expect(geminiMissingKey.llm).toBeUndefined() // Never silently fall back to Bedrock when gemini is chosen
  })

  it('retries transient HTTP 503 and 429 responses up to the bounded limit', async () => {
    let calls = 0
    const impl = (async () => {
      calls++
      if (calls === 1) return new Response(JSON.stringify({}), { status: 503 })
      if (calls === 2) return new Response(JSON.stringify({}), { status: 429 })
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"answer":"recovered"}' }] }, finishReason: 'STOP' }] }), {
        status: 200,
      })
    }) as unknown as typeof fetch

    const llm = new GeminiLlm({ apiKey: 'k', model: 'gemini-3.1-flash-lite', timeoutMs: 1000, retryDelaysMs: [1, 1], fetchImpl: impl })
    const res = await llm.complete({ system: 'S', user: 'U', maxTokens: 64 })
    expect(calls).toBe(3)
    expect(res.text).toBe('{"answer":"recovered"}')
  })

  it('uses the configured secondary Gemini model when primary fails with 503', async () => {
    const urls: string[] = []
    const impl = (async (url: string) => {
      urls.push(url)
      if (url.includes('gemini-3.1-flash-lite')) return new Response(JSON.stringify({}), { status: 503 })
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"answer":"secondary ok"}' }] }, finishReason: 'STOP' }] }), {
        status: 200,
      })
    }) as unknown as typeof fetch

    const llm = new GeminiLlm({
      apiKey: 'k',
      model: 'gemini-3.1-flash-lite',
      fallbackModel: 'gemini-2.5-flash',
      timeoutMs: 1000,
      retryDelaysMs: [1],
      fetchImpl: impl,
    })
    const res = await llm.complete({ system: 'S', user: 'U', maxTokens: 64 })
    expect(res.text).toBe('{"answer":"secondary ok"}')
    expect(urls.filter((u) => u.includes('gemini-3.1-flash-lite')).length).toBe(2)
    expect(urls.some((u) => u.includes('gemini-2.5-flash'))).toBe(true)
  })
})
