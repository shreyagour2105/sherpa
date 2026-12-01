import { API_LIMITS, API_ROUTES, TtsRequestSchema, type SttResponse, type TtsRequest } from '@sherpa/shared'
import { Router, type Response } from 'express'
import multer from 'multer'
import path from 'node:path'
import { readFile } from 'node:fs/promises'
import type { Deps } from '../deps'
import { SingleFlight } from '../lib/singleFlight'
import { signalOf } from '../middleware'
import { AudioCache } from '../services/audioCache'
import { AppError, validateBody } from '../validation/http'

export const STT_MIME_TYPES = ['audio/webm', 'audio/ogg', 'audio/wav', 'audio/x-wav', 'audio/mpeg', 'audio/mp4'] as const
const baseMime = (m: string) => (m.split(';')[0] ?? '').trim().toLowerCase()

/** TTS responds with audio/mpeg (shared contract). This header says whether it is live or cached narration. */
export const SOURCE_HEADER = 'X-Sherpa-Source'

function sendAudio(res: Response, audio: Buffer, source: 'live' | 'fallback') {
  res.setHeader('content-type', 'audio/mpeg')
  res.setHeader('cache-control', 'no-store')
  res.setHeader(SOURCE_HEADER, source)
  res.setHeader('access-control-expose-headers', SOURCE_HEADER)
  res.send(audio)
}

export function voiceRoutes(d: Deps): Router {
  const r = Router()
  const route = (x: { path: string }) => x.path.replace(/^\/api/, '')
  const ttsFlight = new SingleFlight<Buffer>()

  // Pre-generated narration, looked up by the hash of the exact text it was recorded for.
  const preRecorded = new Map<string, string>()
  if (d.content.audio) for (const clip of Object.values(d.content.audio.clips)) preRecorded.set(clip.textHash, clip.file)

  r.post(route(API_ROUTES.tts), validateBody(TtsRequestSchema), async (req, res) => {
    const { text } = req.body as TtsRequest

    // 1) Reviewed lesson narration recorded ahead of time — works with ElevenLabs offline.
    const manifest = d.content.audio
    if (manifest) {
      const file = preRecorded.get(AudioCache.textHash(text, manifest.voiceId, manifest.model))
      if (file) {
        try {
          return void sendAudio(res, await readFile(path.join(d.content.dir, 'audio', file)), 'fallback')
        } catch {
          /* missing file: fall through */
        }
      }
    }

    const voice = d.voice
    if (!voice) throw new AppError('UPSTREAM_UNAVAILABLE', 'Voice narration is not configured. Showing the text instead.', { retryable: false })

    // 2) Runtime cache, then 3) a single upstream call even if several requests arrive together.
    const file = d.runtimeAudio.fileName(text, voice.voiceId, voice.ttsModel)
    const cached = await d.runtimeAudio.read(file)
    if (cached) return void sendAudio(res, cached, 'fallback')
    const audio = await ttsFlight.run(file, async () => {
      const out = await voice.tts(text, signalOf(res))
      await d.runtimeAudio.write(file, out)
      return out
    })
    sendAudio(res, audio, 'live')
  })

  // Audio stays in memory for one request only: never written to disk, never logged.
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: API_LIMITS.audioUploadBytes, files: 1, fields: 4 },
    fileFilter: (_req, file, cb) => {
      if ((STT_MIME_TYPES as readonly string[]).includes(baseMime(file.mimetype))) cb(null, true)
      else cb(new AppError('BAD_REQUEST', `Unsupported audio type "${baseMime(file.mimetype)}". Use webm, ogg, wav, mp3 or mp4.`))
    },
  })

  r.post(route(API_ROUTES.stt), upload.single('audio'), async (req, res) => {
    const file = req.file
    if (!file || file.size === 0) throw new AppError('BAD_REQUEST', 'Send the recording as multipart field "audio".')
    if (!d.voice) throw new AppError('UPSTREAM_UNAVAILABLE', 'Voice questions are not configured. Please type your question.', { retryable: false })
    try {
      const out = await d.voice.stt(file.buffer, baseMime(file.mimetype), signalOf(res))
      if (!out.text) throw new AppError('BAD_REQUEST', "We couldn't hear a question. Try again or type it.")
      res.json({ transcript: out.text.slice(0, API_LIMITS.questionChars), source: 'live' } satisfies SttResponse)
    } finally {
      file.buffer = Buffer.alloc(0)
    }
  })

  return r
}
