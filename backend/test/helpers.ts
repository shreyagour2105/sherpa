import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { TutorContext } from '@sherpa/shared'
import pino from 'pino'
import { createApp } from '../src/app'
import { loadConfig } from '../src/config'
import { loadContent } from '../src/content/store'
import type { Deps } from '../src/deps'
import { createObservabilityStore } from '../src/observability/store'
import { AiDiagnostics } from '../src/services/aiReliability'
import { AudioCache } from '../src/services/audioCache'
import type { VoiceClient } from '../src/services/elevenlabs'
import type { LlmClient, LlmRequest, LlmResult } from '../src/services/llm'

export const TEST_OBS_TOKEN = 'test-observability-token-123456'
export const TEST_OBS_SALT = 'test-observability-salt'

type Reply = string | Error | (() => Promise<string>)

/** Scripted LLM: returns queued replies in order and records every request. */
export class FakeLlm implements LlmClient {
  readonly modelId = 'fake-model'
  calls: LlmRequest[] = []
  private replies: Reply[] = []
  queue(...r: Reply[]) {
    this.replies.push(...r)
    return this
  }
  async complete(req: LlmRequest): Promise<LlmResult> {
    this.calls.push(req)
    const next = this.replies.shift()
    if (next === undefined) throw new Error('FakeLlm: no reply queued')
    if (next instanceof Error) throw next
    return { text: typeof next === 'function' ? await next() : next, latencyMs: 5 }
  }
}

export class FakeVoice implements VoiceClient {
  readonly voiceId = 'voice-test'
  readonly ttsModel = 'tts-test'
  ttsCalls = 0
  sttResult: { text: string } | Error = { text: 'why do we extrude' }
  async tts(text: string) {
    this.ttsCalls++
    await new Promise((r) => setTimeout(r, 20))
    return Buffer.from(`ID3-fake-mp3:${text}`)
  }
  async stt() {
    if (this.sttResult instanceof Error) throw this.sttResult
    return this.sttResult
  }
}

export async function makeApp(over: Partial<Deps> & { env?: Record<string, string> } = {}) {
  const { env, ...rest } = over
  const config = loadConfig({
    NODE_ENV: 'test',
    TRUST_PROXY: 'false',
    OBSERVABILITY_ADMIN_TOKEN: TEST_OBS_TOKEN,
    OBSERVABILITY_SESSION_SALT: TEST_OBS_SALT,
    OBSERVABILITY_DIR: mkdtempSync(path.join(tmpdir(), 'sherpa-test-obs-')),
    ...env,
  })
  const log = pino({ level: 'silent' })
  const deps: Deps = {
    config,
    log,
    content: await loadContent(),
    runtimeAudio: new AudioCache(mkdtempSync(path.join(tmpdir(), 'sherpa-test-audio-'))),
    generated: new Map(),
    observability: await createObservabilityStore(config, log),
    ai: new AiDiagnostics(),
    instance: { startedAt: new Date().toISOString(), workspace: 'test' },
    ...rest,
  }
  return { app: createApp(deps), deps }
}

/** A tutor context as the lesson engine would send it, mid-way through the hero lesson. */
export function ctx(over: Partial<TutorContext> = {}): TutorContext {
  return {
    lessonId: 'cad-sketch-extrude',
    lessonTitle: 'Sketch a rectangle and extrude a block',
    simulator: 'onshape-sim',
    stepId: 'extrude-block',
    stepIndex: 2,
    stepCount: 3,
    stepTitle: 'Extrude 20 mm',
    stepNarration: 'Choose Extrude, select the profile and enter 20 mm.',
    stepHint: 'Click Extrude, pick the rectangle profile, type 20, then confirm.',
    commonMistake: 'Leaving the depth empty or at zero.',
    lessonStatus: 'in_progress',
    simulatorState: { mode: 'sketch', 'sketch.active': true, 'sketch.plane': 'top', 'profile.count': 0 },
    lastAction: null,
    lastValidationFailure: null,
    incorrectAttempts: 0,
    ...over,
  }
}

/** Minimal valid generated lesson for the CAD simulator (model output). */
export const goodLesson = {
  schemaVersion: 1,
  id: 'anything',
  tool: 'onshape-sim',
  title: 'Make a Plate',
  description: 'Sketch and extrude a thin plate.',
  difficulty: 'beginner',
  estimatedDuration: 3,
  sources: [{ title: 'Model made this up', usage: 'not trusted' }],
  steps: [
    {
      id: 'start',
      title: 'Start a sketch',
      target: 'cad.toolbar.sketch',
      narration: 'Click Sketch, then pick the Top plane.',
      ghostAction: { type: 'click', target: 'cad.toolbar.sketch' },
      completion: { op: 'equals', field: 'mode', value: 'sketch' },
      hint: 'Click Sketch.',
      commonMistake: 'Not starting a sketch.',
      allowedTargets: ['cad.tree.plane.top'],
    },
    {
      id: 'extrude',
      title: 'Extrude it',
      target: 'cad.props.depth',
      narration: 'Enter a depth of 5 millimetres.',
      ghostAction: { type: 'type', target: 'cad.props.depth', value: '5' },
      completion: { op: 'inRange', field: 'solid.depth', min: 5, max: 5 },
      hint: 'Type 5.',
      commonMistake: 'Zero depth.',
    },
  ],
}

export const json = (o: unknown) => JSON.stringify(o)
