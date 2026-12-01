/**
 * Verifies the ElevenLabs key + voice with one short TTS call, then round-trips it through STT.
 * Usage: npm run check:elevenlabs -w backend
 */
import '../src/env'
import { writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { loadConfig } from '../src/config'
import { ElevenLabsClient } from '../src/services/elevenlabs'

const { elevenlabs: e, integrations } = loadConfig()
if (!integrations.elevenlabs) {
  console.log('✗ ELEVENLABS_API_KEY and ELEVENLABS_VOICE_ID must both be set in .env')
  process.exit(1)
}
const client = new ElevenLabsClient({ apiKey: e.apiKey!, voiceId: e.voiceId!, ttsModel: e.ttsModel, sttModel: e.sttModel, timeoutMs: 30_000 })

let t = Date.now()
const audio = await client.tts("Hi, I'm Ecto. Click Sketch to begin.")
console.log(`✓ TTS ${audio.length} bytes in ${Date.now() - t} ms`)
// os.tmpdir() works on Windows (C:\Users\<you>\AppData\Local\Temp), macOS and Linux.
const out = path.join(tmpdir(), 'ecto-check.mp3')
await writeFile(out, audio)
console.log(`  saved ${out} — open it to hear Ecto's voice`)
t = Date.now()
const stt = await client.stt(audio, 'audio/mpeg')
console.log(`✓ STT in ${Date.now() - t} ms: "${stt.text}" (${stt.languageCode ?? '?'})`)
