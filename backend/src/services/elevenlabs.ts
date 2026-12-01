import { AppError, isAbortError } from '../validation/http'

export interface VoiceClient {
  readonly voiceId: string
  readonly ttsModel: string
  tts(text: string, signal?: AbortSignal): Promise<Buffer>
  stt(audio: Buffer, mimeType: string, signal?: AbortSignal): Promise<{ text: string; languageCode?: string }>
}

const BASE = 'https://api.elevenlabs.io'

export interface ElevenLabsOptions {
  apiKey: string
  voiceId: string
  ttsModel: string
  sttModel: string
  timeoutMs: number
  fetchImpl?: typeof fetch
}

export class ElevenLabsClient implements VoiceClient {
  readonly voiceId: string
  readonly ttsModel: string
  private readonly o: ElevenLabsOptions
  private readonly fetchImpl: typeof fetch

  constructor(options: ElevenLabsOptions) {
    this.o = options
    this.voiceId = options.voiceId
    this.ttsModel = options.ttsModel
    this.fetchImpl = options.fetchImpl ?? fetch
  }

  private signals(outer?: AbortSignal) {
    const timeout = AbortSignal.timeout(this.o.timeoutMs)
    return { signal: outer ? AbortSignal.any([outer, timeout]) : timeout, timeout }
  }

  async tts(text: string, outer?: AbortSignal): Promise<Buffer> {
    const { signal, timeout } = this.signals(outer)
    try {
      const res = await this.fetchImpl(`${BASE}/v1/text-to-speech/${encodeURIComponent(this.voiceId)}?output_format=mp3_44100_128`, {
        method: 'POST',
        signal,
        headers: { 'xi-api-key': this.o.apiKey, 'content-type': 'application/json', accept: 'audio/mpeg' },
        body: JSON.stringify({ text, model_id: this.ttsModel, voice_settings: { stability: 0.5, similarity_boost: 0.75 } }),
      })
      if (!res.ok) throw upstreamError('Text-to-speech', res.status)
      return Buffer.from(await res.arrayBuffer())
    } catch (e) {
      throw mapVoiceError(e, 'Text-to-speech', timeout.aborted)
    }
  }

  async stt(audio: Buffer, mimeType: string, outer?: AbortSignal) {
    const { signal, timeout } = this.signals(outer)
    try {
      const form = new FormData()
      form.append('model_id', this.o.sttModel)
      form.append('file', new Blob([new Uint8Array(audio)], { type: mimeType }), 'question')
      const res = await this.fetchImpl(`${BASE}/v1/speech-to-text`, { method: 'POST', signal, headers: { 'xi-api-key': this.o.apiKey }, body: form })
      if (!res.ok) throw upstreamError('Speech-to-text', res.status)
      const json = (await res.json()) as { text?: unknown; language_code?: unknown }
      if (typeof json.text !== 'string') throw new AppError('UPSTREAM_UNAVAILABLE', 'Speech-to-text returned no transcript.')
      return { text: json.text.trim(), languageCode: typeof json.language_code === 'string' ? json.language_code : undefined }
    } catch (e) {
      throw mapVoiceError(e, 'Speech-to-text', timeout.aborted)
    }
  }
}

function upstreamError(what: string, status: number): AppError {
  if (status === 401 || status === 403) return new AppError('UPSTREAM_UNAVAILABLE', `${what} credentials were rejected.`, { retryable: false })
  if (status === 429) return new AppError('UPSTREAM_UNAVAILABLE', `${what} quota or rate limit reached.`)
  if (status === 400 || status === 422) return new AppError('BAD_REQUEST', `${what} rejected the input.`)
  return new AppError('UPSTREAM_UNAVAILABLE', `${what} service failed (HTTP ${status}).`)
}

function mapVoiceError(e: unknown, what: string, timedOut: boolean): AppError {
  if (e instanceof AppError) return e
  if (timedOut || isAbortError(e)) return new AppError('UPSTREAM_TIMEOUT', `${what} timed out.`)
  return new AppError('UPSTREAM_UNAVAILABLE', `${what} service is unreachable.`)
}
