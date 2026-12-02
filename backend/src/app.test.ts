import type { AddressInfo } from 'node:net'
import type { Server } from 'node:http'
import { ApiErrorSchema, GenerateLessonResponseSchema, HealthResponseSchema, SIMULATOR_IDS, TutorAnswerSchema, TutorHintResponseSchema, type SimulatorId } from '@sherpa/shared'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { buildDeps, createApp } from './app'
import { loadConfig } from './config'
import type { Deps } from './deps'

let server: Server
let base = ''
let deps: Deps

beforeAll(async () => {
  deps = await buildDeps(
    loadConfig({ PORT: '0', NODE_ENV: 'test', ELEVENLABS_API_KEY: 'test-only-not-a-secret', ELEVENLABS_VOICE_ID: 'test-voice' }),
  )
  const app = createApp(deps)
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
    const err = ApiErrorSchema.parse(await invalid.json()).error
    expect(err.code).toBe('VALIDATION_FAILED')
    expect(err.message).toContain('Invalid tool:')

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

  it('registers all Digital Electronics lessons and accepts /api/tutor/ask across all five simulators', async () => {
    for (const id of ['de-and-gate', 'de-or-not-gates', 'de-nand-nor-xor', 'de-truth-tables', 'de-half-adder']) {
      expect(deps.content.lessons.has(id)).toBe(true)
    }

    const sampleLessonBySim: Record<SimulatorId, string> = {
      'onshape-sim': 'cad-orientation',
      'digital-electronics-sim': 'de-and-gate',
      'github-sim': 'github-explore-repo',
      'git-sim': 'git-init',
      'octave-sim': 'octave-command-window',
      'linux-sim': 'linux-navigate',
      'python-sim': 'python-values',
      'c-sim': 'c-types',
      'arduino-sim': 'arduino-blink',
      'kicad-sim': 'kicad-schematic',
      'web-sim': 'web-structure',
      'security-sim': 'sec-passwords',
      'blender-sim': 'blender-objects',
    }

    // A dedicated app instance keeps this loop within its own rate-limit window (20 tutor calls a minute).
    const loopServer = await new Promise<Server>((resolve) => {
      const s = createApp(deps).listen(0, () => resolve(s))
    })
    const loopBase = `http://127.0.0.1:${(loopServer.address() as AddressInfo).port}`
    const post = (path: string, body: unknown) =>
      fetch(`${loopBase}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    for (const simulator of SIMULATOR_IDS) {
      const lesson = deps.content.lessons.get(sampleLessonBySim[simulator])!
      const step = lesson.steps[0]
      const res = await post('/api/tutor/ask', {
        question: simulator === 'digital-electronics-sim' ? 'When does an AND gate output 1?' : 'What should I do next?',
        context: {
          lessonId: lesson.id,
          lessonTitle: lesson.title,
          simulator,
          stepId: step.id,
          stepIndex: 0,
          stepCount: lesson.steps.length,
          stepTitle: step.title,
          stepNarration: step.narration,
          stepHint: step.hint,
          commonMistake: step.commonMistake,
          lessonStatus: 'in_progress',
          simulatorState: simulator === 'digital-electronics-sim' ? { mode: 'single-gate', 'gate.type': 'AND', 'input.a': 0, 'input.b': 1, 'output.value': 0 } : {},
          lastAction: null,
          lastValidationFailure: null,
          incorrectAttempts: 0,
        },
      })
      expect(res.status).toBe(200)
      const parsed = TutorAnswerSchema.parse(await res.json())
      expect(parsed.source).toBe('fallback')
    }
    await new Promise<void>((resolve) => loopServer.close(() => resolve()))
  })

  it('routes valid Digital Electronics questions to the configured LLM and returns live answers', async () => {
    const prevLlm = deps.llm
    deps.llm = {
      modelId: 'gemini-3.1-flash-lite',
      complete: async () => ({
        text: JSON.stringify({ answer: 'An AND gate outputs 1 only when both inputs A and B are 1.', suggestedTarget: 'de.gate.and' }),
        latencyMs: 12,
      }),
    }
    try {
      const lesson = deps.content.lessons.get('de-and-gate')!
      const step = lesson.steps[0]
      const res = await post('/api/tutor/ask', {
        question: 'When does an AND gate output 1?',
        context: {
          lessonId: lesson.id,
          lessonTitle: lesson.title,
          simulator: 'digital-electronics-sim',
          stepId: step.id,
          stepIndex: 0,
          stepCount: lesson.steps.length,
          stepTitle: step.title,
          stepNarration: step.narration,
          stepHint: step.hint,
          commonMistake: step.commonMistake,
          lessonStatus: 'in_progress',
          simulatorState: { mode: 'single-gate', 'gate.type': 'AND', 'input.a': 0, 'input.b': 1, 'output.value': 0 },
          lastAction: null,
          lastValidationFailure: null,
          incorrectAttempts: 0,
        },
      })
      expect(res.status).toBe(200)
      const parsed = TutorAnswerSchema.parse(await res.json())
      expect(parsed.source).toBe('live')
      expect(parsed.answer).toContain('AND gate outputs 1')
      expect(parsed.suggestedTarget).toBe('de.gate.and')
    } finally {
      deps.llm = prevLlm
    }
  })

  it('answers CAD Reset view questions with Reset view (not Orbit) in offline fallback and speaks Gemini answers via TTS', async () => {
    const cadLesson = deps.content.lessons.get('cad-orientation')!
    const step = cadLesson.steps[0]
    const cadContext = {
      lessonId: cadLesson.id,
      lessonTitle: cadLesson.title,
      simulator: 'onshape-sim' as const,
      stepId: step.id,
      stepIndex: 0,
      stepCount: cadLesson.steps.length,
      stepTitle: step.title,
      stepNarration: step.narration,
      stepHint: step.hint,
      commonMistake: step.commonMistake,
      lessonStatus: 'in_progress' as const,
      simulatorState: {},
      lastAction: null,
      lastValidationFailure: null,
      incorrectAttempts: 0,
    }

    for (const q of ['How do I get back to the default CAD view?', 'How do I recenter the 3D model?']) {
      const res = await post('/api/tutor/ask', { question: q, context: cadContext })
      expect(res.status).toBe(200)
      const parsed = TutorAnswerSchema.parse(await res.json())
      expect(parsed.source).toBe('fallback')
      expect(parsed.answer).toContain('Reset view')
      expect(parsed.answer).not.toContain('Orbit')
      expect(parsed.suggestedTarget).toBe('cad.toolbar.reset-view')
    }

    const prevLlm = deps.llm
    const prevVoice = deps.voice
    const spokenTexts: string[] = []
    const expectedReply = `2 + 3 equals 5 (${Date.now()}).`
    deps.llm = {
      modelId: 'gemini:gemini-3.1-flash-lite',
      complete: async ({ user }) => ({
        text: JSON.stringify({
          answer: user.includes('2+3') ? expectedReply : 'Click Reset view in the top toolbar.',
        }),
        latencyMs: 10,
      }),
    }
    deps.voice = {
      voiceId: 'test-voice',
      ttsModel: 'eleven_multilingual_v2',
      tts: async (text: string) => {
        spokenTexts.push(text)
        return Buffer.from('ID3mock-mp3')
      },
      stt: async () => ({ text: 'What is 2+3?' }),
    }
    try {
      const askRes = await post('/api/tutor/ask', { question: 'What is 2+3?', context: cadContext })
      expect(askRes.status).toBe(200)
      const answer = TutorAnswerSchema.parse(await askRes.json())
      expect(answer.source).toBe('live')
      expect(answer.answer).toBe(expectedReply)

      const ttsRes = await post('/api/voice/tts', { text: answer.answer })
      expect(ttsRes.status).toBe(200)
      expect(spokenTexts).toEqual([expectedReply])
    } finally {
      deps.llm = prevLlm
      deps.voice = prevVoice
    }
  })

  it('covers sketch, plane, and extrude FAQs offline without returning unrelated step instructions for off-topic queries, and tolerates null suggestedTarget', async () => {
    const cadLesson = deps.content.lessons.get('cad-orientation')!
    const step = cadLesson.steps[0]
    const cadContext = {
      lessonId: cadLesson.id,
      lessonTitle: cadLesson.title,
      simulator: 'onshape-sim' as const,
      stepId: step.id,
      stepIndex: 0,
      stepCount: cadLesson.steps.length,
      stepTitle: step.title,
      stepNarration: step.narration,
      stepHint: step.hint,
      commonMistake: step.commonMistake,
      lessonStatus: 'in_progress' as const,
      simulatorState: {},
      lastAction: null,
      lastValidationFailure: null,
      incorrectAttempts: 0,
    }

    const faqChecks = [
      { q: 'How do I create a sketch?', expectText: 'Click Sketch in the top toolbar' },
      { q: 'How do I select a plane?', expectText: 'Click Top, Front, or Right' },
      { q: 'How do I extrude a sketch?', expectText: 'click Extrude' },
    ]
    for (const c of faqChecks) {
      const res = await post('/api/tutor/ask', { question: c.q, context: cadContext })
      expect(res.status).toBe(200)
      const parsed = TutorAnswerSchema.parse(await res.json())
      expect(parsed.source).toBe('fallback')
      expect(parsed.answer).toContain(c.expectText)
    }

    const offTopic = await post('/api/tutor/ask', { question: 'What is the weather today?', context: cadContext })
    expect(offTopic.status).toBe(200)
    const offParsed = TutorAnswerSchema.parse(await offTopic.json())
    expect(offParsed.source).toBe('fallback')
    expect(offParsed.answer).not.toContain('Press and hold the left mouse button')

    const prevLlm = deps.llm
    deps.llm = {
      modelId: 'gemini:gemini-3.1-flash-lite',
      complete: async () => ({
        text: JSON.stringify({ answer: '2 + 3 is 5.', suggestedTarget: null, reasoning: 'extra key' }),
        latencyMs: 8,
      }),
    }
    try {
      const res = await post('/api/tutor/ask', { question: 'What is 2+3?', context: cadContext })
      expect(res.status).toBe(200)
      const parsed = TutorAnswerSchema.parse(await res.json())
      expect(parsed.source).toBe('live')
      expect(parsed.answer).toBe('2 + 3 is 5.')
    } finally {
      deps.llm = prevLlm
    }
  })

  it('serves built frontend SPA routes and assets while keeping API 404s JSON and missing assets 404', async () => {
    const { mkdtemp, mkdir, writeFile, rm } = await import('node:fs/promises')
    const { tmpdir } = await import('node:os')
    const path = await import('node:path')
    const dir = await mkdtemp(path.join(tmpdir(), 'sherpa-spa-test-'))
    await mkdir(path.join(dir, 'assets'), { recursive: true })
    await writeFile(path.join(dir, 'index.html'), '<!doctype html><html><body><div id="root">sherpa-spa</div></body></html>')
    await writeFile(path.join(dir, 'assets', 'app-123.js'), 'console.log("ok")')
    await writeFile(path.join(dir, 'assets', 'app-123.css'), 'body{margin:0}')

    const spaDeps = await buildDeps(loadConfig({ PORT: '0', NODE_ENV: 'test', FRONTEND_DIR: dir }))
    const spaServer = await new Promise<Server>((resolve) => {
      const s = createApp(spaDeps).listen(0, () => resolve(s))
    })
    const spaBase = `http://127.0.0.1:${(spaServer.address() as AddressInfo).port}`

    try {
      for (const route of ['/', '/courses', '/learn/de-and-gate']) {
        const res = await fetch(`${spaBase}${route}`)
        expect(res.status).toBe(200)
        expect(res.headers.get('content-type')).toContain('text/html')
        expect(await res.text()).toContain('sherpa-spa')
      }

      const js = await fetch(`${spaBase}/assets/app-123.js`)
      expect(js.status).toBe(200)
      expect(js.headers.get('cache-control')).toContain('immutable')
      expect(await js.text()).toContain('console.log("ok")')

      const css = await fetch(`${spaBase}/assets/app-123.css`)
      expect(css.status).toBe(200)
      expect(css.headers.get('cache-control')).toContain('immutable')

      const health = await fetch(`${spaBase}/api/health`)
      expect(health.status).toBe(200)
      expect(HealthResponseSchema.parse(await health.json()).status).toBe('ok')

      const apiMissing = await fetch(`${spaBase}/api/does-not-exist`)
      expect(apiMissing.status).toBe(404)
      expect(ApiErrorSchema.parse(await apiMissing.json()).error.code).toBe('NOT_FOUND')

      const assetMissing = await fetch(`${spaBase}/assets/missing.js`)
      expect(assetMissing.status).toBe(404)
      expect(await assetMissing.text()).not.toContain('sherpa-spa')

      const mapMissing = await fetch(`${spaBase}/index.js.map`)
      expect(mapMissing.status).toBe(404)
    } finally {
      await new Promise<void>((resolve) => spaServer.close(() => resolve()))
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('forwards bounded conversation history to the LLM and provides simulator-aware hints across all five courses', async () => {
    const testServer = await new Promise<Server>((resolve) => {
      const s = createApp(deps).listen(0, () => resolve(s))
    })
    const testBase = `http://127.0.0.1:${(testServer.address() as AddressInfo).port}`
    const postLocal = (path: string, body: unknown) =>
      fetch(`${testBase}${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      })

    try {
      const deLesson = deps.content.lessons.get('de-and-gate')!
      const step = deLesson.steps[0]
      const deContext = {
        lessonId: deLesson.id,
        lessonTitle: deLesson.title,
        simulator: 'digital-electronics-sim' as const,
        stepId: step.id,
        stepIndex: 0,
        stepCount: deLesson.steps.length,
        stepTitle: step.title,
        stepNarration: step.narration,
        stepHint: step.hint,
        commonMistake: step.commonMistake,
        lessonStatus: 'in_progress' as const,
        simulatorState: { mode: 'single-gate', 'gate.type': 'AND', 'input.a': 0, 'input.b': 1, 'output.value': 0 },
        lastAction: null,
        lastValidationFailure: null,
        incorrectAttempts: 0,
      }

      // Offline DE + Git FAQs
      const deAnd = await postLocal('/api/tutor/ask', { question: 'When does an AND gate output 1?', context: deContext })
      expect(deAnd.status).toBe(200)
      expect(TutorAnswerSchema.parse(await deAnd.json()).answer).toMatch(/every input is 1|both Input A and Input B are 1/i)

      const deMorgan = await postLocal('/api/tutor/ask', { question: "Explain De Morgan's theorem.", context: deContext })
      expect(deMorgan.status).toBe(200)
      expect(TutorAnswerSchema.parse(await deMorgan.json()).answer).toContain('NOT (A AND B)')

      // History forwarding to LLM
      const prevLlm = deps.llm
      let seenPrompt = ''
      deps.llm = {
        modelId: 'gemini:gemini-3.1-flash-lite',
        complete: async ({ user }) => {
          seenPrompt = user
          return { text: JSON.stringify({ answer: 'A half-adder uses XOR for Sum and AND for Carry.' }), latencyMs: 5 }
        },
      }
      try {
        const res = await postLocal('/api/tutor/ask', {
          question: 'How does that relate to a half-adder?',
          context: deContext,
          history: [
            { role: 'learner', text: 'When does an AND gate output 1?' },
            { role: 'ecto', text: 'Only when both inputs are 1.' },
          ],
        })
        expect(res.status).toBe(200)
        expect(TutorAnswerSchema.parse(await res.json()).source).toBe('live')
        expect(seenPrompt).toContain('Recent conversation')
        expect(seenPrompt).toContain('Learner: When does an AND gate output 1?')
      } finally {
        deps.llm = prevLlm
      }

      // Simulator-aware hint for Git when repo is uninitialized
      const gitLesson = deps.content.lessons.get('git-init')!
      const gitHint = await postLocal('/api/tutor/hint', {
        reason: 'requested',
        context: {
          lessonId: gitLesson.id,
          lessonTitle: gitLesson.title,
          simulator: 'git-sim',
          stepId: gitLesson.steps[1]?.id ?? gitLesson.steps[0].id,
          stepIndex: 0,
          stepCount: gitLesson.steps.length,
          stepTitle: gitLesson.steps[0].title,
          stepNarration: gitLesson.steps[0].narration,
          stepHint: gitLesson.steps[0].hint,
          commonMistake: gitLesson.steps[0].commonMistake,
          lessonStatus: 'in_progress',
          simulatorState: { initialized: false, 'staged.count': 0 },
          lastAction: null,
          lastValidationFailure: null,
          incorrectAttempts: 0,
        },
      })
      expect(gitHint.status).toBe(200)
      expect(TutorHintResponseSchema.parse(await gitHint.json()).hint).toContain('git init')
    } finally {
      await new Promise<void>((resolve) => testServer.close(() => resolve()))
    }
  })
})
