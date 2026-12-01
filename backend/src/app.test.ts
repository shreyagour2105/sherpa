import type { AddressInfo } from 'node:net'
import type { Server } from 'node:http'
import { ApiErrorSchema, GenerateLessonResponseSchema, HealthResponseSchema } from '@sherpa/shared'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { buildDeps, createApp } from './app'
import { loadConfig } from './config'

let server: Server
let base = ''

beforeAll(async () => {
  const app = createApp(
    await buildDeps(loadConfig({ PORT: '0', NODE_ENV: 'test', ELEVENLABS_API_KEY: 'test-only-not-a-secret', ELEVENLABS_VOICE_ID: 'test-voice' })),
  )
  server = await new Promise<Server>((resolve) => {
    const s = app.listen(0, () => resolve(s))
  })
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())))

const post = (path: string, body: unknown, raw = false) =>
  fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: raw ? (body as string) : JSON.stringify(body),
  })

describe('sherpa api scaffold', () => {
  it('reports health and integration presence without leaking secrets', async () => {
    const res = await fetch(`${base}/api/health`)
    expect(res.status).toBe(200)
    const text = await res.text()
    expect(text).not.toContain('test-only-not-a-secret')
    const body = HealthResponseSchema.parse(JSON.parse(text))
    expect(body.integrations).toEqual({ bedrock: 'not_configured', elevenlabs: 'configured' })
  })

  it('validates requests before reaching AI services', async () => {
    const invalid = await post('/api/lessons/generate', { tool: 'photoshop', topic: 'x' })
    expect(invalid.status).toBe(422)
    expect(ApiErrorSchema.parse(await invalid.json()).error.code).toBe('VALIDATION_FAILED')

    // Bedrock is not configured here, so a valid request gets the reviewed lesson, clearly labelled.
    const valid = await post('/api/lessons/generate', { tool: 'onshape-sim', topic: 'Extrude a cylinder' })
    expect(valid.status).toBe(200)
    expect(GenerateLessonResponseSchema.parse(await valid.json()).source).toBe('fallback')
  })

  it('rejects malformed JSON, oversized bodies, unknown routes and non-GitHub tour URLs', async () => {
    expect((await post('/api/tutor/ask', '{bad', true)).status).toBe(400)
    expect((await post('/api/voice/tts', { text: 'a'.repeat(40_000) })).status).toBe(413)
    expect((await fetch(`${base}/api/nope`)).status).toBe(404)
    const tour = await post('/api/github/tour', { repoUrl: 'https://evil.example.com/a/b' })
    expect(tour.status).toBe(422)
  })
})
