import express from 'express'
import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { requestDeadline, signalOf } from '../src/middleware'
import { heuristicStops } from '../src/routes/github'
import { STT_MIME_TYPES } from '../src/routes/voice'
import { GithubReader, TOUR_LIMITS, filterTree } from '../src/services/github'
import { AppError } from '../src/validation/http'
import { FakeVoice, makeApp } from './helpers'

describe('foundation', () => {
  it('health reports integrations without leaking secrets', async () => {
    const { app } = await makeApp({ env: { ELEVENLABS_API_KEY: 'sk_super_secret', ELEVENLABS_VOICE_ID: 'v', GITHUB_TOKEN: 'ghp_secret' } })
    const res = await request(app).get('/api/health')
    expect(res.status).toBe(200)
    expect(res.text).not.toMatch(/sk_super_secret|ghp_secret/)
  })

  it('allows configured origins only', async () => {
    const { app } = await makeApp()
    expect((await request(app).get('/api/health').set('origin', 'http://localhost:5173')).headers['access-control-allow-origin']).toBe('http://localhost:5173')
    expect((await request(app).get('/api/health').set('origin', 'https://evil.example')).headers['access-control-allow-origin']).toBeUndefined()
  })

  it('rate limits AI routes', async () => {
    const { app } = await makeApp()
    let last = 0
    for (let i = 0; i < 22; i++) last = (await request(app).post('/api/tutor/ask').send({})).status
    expect(last).toBe(429)
  })

  it('serves reviewed lessons read-only', async () => {
    const { app } = await makeApp()
    const list = await request(app).get('/api/lessons')
    expect(list.body.lessons.map((l: { id: string }) => l.id).sort()).toEqual([
      'arduino-blink',
      'arduino-sensor',
      'arduino-timing',
      'blender-modeling',
      'blender-objects',
      'blender-render',
      'c-compile-run',
      'c-fix-errors',
      'c-types',
      'cad-build-to-spec',
      'cad-edit-sketch',
      'cad-front-plane-plate',
      'cad-orientation',
      'cad-sketch-extrude',
      'de-and-gate',
      'de-half-adder',
      'de-nand-nor-xor',
      'de-or-not-gates',
      'de-truth-tables',
      'git-branches',
      'git-first-commit',
      'git-track-changes',
      'github-branch-commit',
      'github-fix-issue',
      'github-fork-actions-release',
      'github-issues',
      'github-pull-request',
      'github-repo-tour',
      'kicad-footprints',
      'kicad-pcb',
      'kicad-schematic',
      'linux-files',
      'linux-navigate',
      'linux-pipes',
      'octave-command-window',
      'octave-elementwise',
      'octave-plot',
      'python-decisions',
      'python-lists',
      'python-values',
      'sec-access-control',
      'sec-passwords',
      'sec-sql-injection',
      'web-interactive',
      'web-structure',
      'web-style',
    ])
    expect((await request(app).get('/api/lessons/nope')).status).toBe(404)
  })

  it('aborts upstream work when the deadline passes', async () => {
    let aborted = false
    const app = express()
    app.use(requestDeadline(100))
    app.get('/slow', async (_req, res) => {
      await new Promise((r) => setTimeout(r, 300))
      aborted = signalOf(res).aborted
      if (!res.headersSent) res.json({ ok: true })
    })
    const res = await request(app).get('/slow')
    expect(res.status).toBe(504)
    expect(res.body.error.code).toBe('UPSTREAM_TIMEOUT')
    await new Promise((r) => setTimeout(r, 300))
    expect(aborted).toBe(true)
  })
})

describe('voice', () => {
  it('TTS returns audio, generates once for concurrent requests, then serves the cache', async () => {
    const voice = new FakeVoice()
    const { app } = await makeApp({ voice })
    const body = { text: 'Click Sketch to begin.' }
    const [a, b] = await Promise.all([request(app).post('/api/voice/tts').send(body), request(app).post('/api/voice/tts').send(body)])
    expect(a.status).toBe(200)
    expect(a.headers['content-type']).toMatch(/audio\/mpeg/)
    expect(voice.ttsCalls).toBe(1)
    expect([a.headers['x-sherpa-source'], b.headers['x-sherpa-source']]).toContain('live')
    const again = await request(app).post('/api/voice/tts').send(body)
    expect(again.headers['x-sherpa-source']).toBe('fallback')
    expect(voice.ttsCalls).toBe(1)
  })

  it('TTS without ElevenLabs is an honest, non-retryable error', async () => {
    const { app } = await makeApp()
    const res = await request(app).post('/api/voice/tts').send({ text: 'hello' })
    expect(res.status).toBe(503)
    expect(res.body.error).toMatchObject({ code: 'UPSTREAM_UNAVAILABLE', retryable: false })
  })

  it('STT transcribes a valid upload', async () => {
    const { app } = await makeApp({ voice: new FakeVoice() })
    const res = await request(app).post('/api/voice/stt').attach('audio', Buffer.from('webm'), { filename: 'q.webm', contentType: 'audio/webm;codecs=opus' })
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ transcript: 'why do we extrude', source: 'live' })
  })

  it('STT rejects wrong types, files over 2 MB and missing files', async () => {
    const { app } = await makeApp({ voice: new FakeVoice() })
    expect((await request(app).post('/api/voice/stt').attach('audio', Buffer.from('x'), { filename: 'a.txt', contentType: 'text/plain' })).status).toBe(400)
    expect((await request(app).post('/api/voice/stt').attach('audio', Buffer.alloc(3 * 1024 * 1024), { filename: 'a.webm', contentType: 'audio/webm' })).status).toBe(413)
    expect((await request(app).post('/api/voice/stt').field('x', 'y')).status).toBe(400)
    expect(STT_MIME_TYPES).toContain('audio/webm')
  })

  it('STT surfaces upstream failures and empty transcripts clearly', async () => {
    const voice = new FakeVoice()
    voice.sttResult = new AppError('UPSTREAM_UNAVAILABLE', 'Speech-to-text service failed (HTTP 500).')
    const { app } = await makeApp({ voice })
    const up = await request(app).post('/api/voice/stt').attach('audio', Buffer.from('a'), { filename: 'q.webm', contentType: 'audio/webm' })
    expect(up.status).toBe(503)
    expect(up.body.error.retryable).toBe(true)
    voice.sttResult = { text: '' }
    const empty = await request(app).post('/api/voice/stt').attach('audio', Buffer.from('a'), { filename: 'q.webm', contentType: 'audio/webm' })
    expect(empty.body.error.message).toMatch(/couldn't hear/)
  })
})

function fakeFetch(routes: [string, { status?: number; json?: unknown; text?: string }][]) {
  const seen: string[] = []
  const impl = (async (url: string, init?: RequestInit) => {
    seen.push(init?.method ?? 'GET')
    const r = routes.find(([k]) => url.includes(k))?.[1] ?? { status: 404 }
    return new Response(r.text ?? JSON.stringify(r.json ?? {}), { status: r.status ?? 200 })
  }) as unknown as typeof fetch
  return { impl, seen }
}

describe('github tour (stretch)', () => {
  it('is disabled by default', async () => {
    const { app } = await makeApp()
    const res = await request(app).post('/api/github/tour').send({ repoUrl: 'https://github.com/octocat/Hello-World' })
    expect(res.body.error.code).toBe('NOT_IMPLEMENTED')
  })

  it('caps size and depth, skipping vendored, generated and binary files', () => {
    const entries = [
      { path: 'README.md', type: 'blob' },
      { path: 'node_modules/x/index.js', type: 'blob' },
      { path: 'dist/app.js', type: 'blob' },
      { path: 'a/b/c/d.ts', type: 'blob' },
      { path: 'logo.png', type: 'blob' },
      ...Array.from({ length: 300 }, (_, i) => ({ path: `src/f${i}.ts`, type: 'blob' })),
    ]
    const { files, truncated } = filterTree(entries)
    expect(files).toHaveLength(TOUR_LIMITS.maxEntries)
    expect(truncated).toBe(true)
    expect(files.some((f) => /node_modules|dist\/|a\/b\/c|\.png/.test(f))).toBe(false)
  })

  it('rejects private and oversized repositories and only ever uses GET', async () => {
    const meta = (o: object) => ['/repos/a/b', { json: { name: 'b', owner: { login: 'a' }, default_branch: 'main', description: null, ...o } }] as [string, { json: unknown }]
    await expect(new GithubReader(undefined, 1000, fakeFetch([meta({ private: true, size: 1 })]).impl).snapshot('a', 'b')).rejects.toMatchObject({ code: 'BAD_REQUEST' })
    await expect(new GithubReader(undefined, 1000, fakeFetch([meta({ private: false, size: 9e6 })]).impl).snapshot('a', 'b')).rejects.toMatchObject({ code: 'PAYLOAD_TOO_LARGE' })
    const ok = fakeFetch([
      ['/git/trees/', { json: { tree: ['README.md', 'package.json', 'src/index.ts', 'test/a.test.ts'].map((p) => ({ path: p, type: 'blob' })) } }],
      ['/readme', { text: 'x'.repeat(10_000) }],
      meta({ private: false, size: 10 }),
    ])
    const snap = await new GithubReader(undefined, 1000, ok.impl).snapshot('a', 'b')
    expect(snap.readme).toHaveLength(TOUR_LIMITS.readmeChars)
    expect(ok.seen.every((m) => m === 'GET')).toBe(true)
    expect(heuristicStops(snap).map((s) => s.path)).toEqual(['README.md', 'package.json', 'src/index.ts', 'test/a.test.ts'])
  })
})
