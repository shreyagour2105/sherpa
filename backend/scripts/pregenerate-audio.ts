/**
 * Pre-generates Ecto narration for every reviewed lesson step into content/audio/<lessonId>/,
 * and writes content/audio/manifest.json. Only clips whose narration changed are regenerated.
 *
 *   npm run audio:pregen -w backend
 *   npm run audio:pregen -w backend -- --write-audio-urls   # also set step.audioUrl in the lesson JSON
 */
import '../src/env'
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { loadConfig } from '../src/config'
import { AudioManifestSchema, type AudioManifest } from '../src/content/schemas'
import { DEFAULT_CONTENT_DIR, loadContent } from '../src/content/store'
import { AudioCache } from '../src/services/audioCache'
import { ElevenLabsClient } from '../src/services/elevenlabs'

const { elevenlabs: e, integrations, contentDir } = loadConfig()
if (!integrations.elevenlabs) {
  console.error('✗ ELEVENLABS_API_KEY and ELEVENLABS_VOICE_ID must both be set in .env')
  process.exit(1)
}
const writeUrls = process.argv.includes('--write-audio-urls')
const dir = contentDir ?? DEFAULT_CONTENT_DIR
const voice = new ElevenLabsClient({ apiKey: e.apiKey!, voiceId: e.voiceId!, ttsModel: e.ttsModel, sttModel: e.sttModel, timeoutMs: 60_000 })
const content = await loadContent(dir)
const audioDir = path.join(dir, 'audio')
const cache = new AudioCache(audioDir)
const manifestPath = path.join(audioDir, 'manifest.json')

let manifest: AudioManifest = { version: 1, voiceId: voice.voiceId, model: voice.ttsModel, clips: {} }
try {
  const prev = AudioManifestSchema.parse(JSON.parse(await readFile(manifestPath, 'utf8')))
  if (prev.voiceId === voice.voiceId && prev.model === voice.ttsModel) manifest = prev
} catch {
  /* first run */
}

let generated = 0
let unchanged = 0
for (const lesson of content.lessons.values()) {
  for (const step of lesson.steps) {
    const key = `${lesson.id}/${step.id}`
    const textHash = AudioCache.textHash(step.narration, voice.voiceId, voice.ttsModel)
    const file = `${lesson.id}/${step.id}.mp3`
    if (manifest.clips[key]?.textHash === textHash && (await cache.read(file))) {
      unchanged++
      continue
    }
    const t = Date.now()
    const audio = await voice.tts(step.narration)
    await cache.write(file, audio)
    manifest.clips[key] = { file, textHash, bytes: audio.length }
    generated++
    console.log(`✓ ${key}  ${audio.length} bytes  ${Date.now() - t} ms`)
  }
  if (writeUrls) {
    const lessonPath = path.join(dir, 'lessons', `${lesson.id}.json`)
    const raw = JSON.parse(await readFile(lessonPath, 'utf8')) as { steps: { id: string; audioUrl?: string }[] }
    for (const s of raw.steps) s.audioUrl = `/audio/${lesson.id}/${s.id}.mp3`
    await writeFile(lessonPath, `${JSON.stringify(raw, null, 2)}\n`)
    console.log(`  set audioUrl on ${raw.steps.length} steps in ${path.basename(lessonPath)}`)
  }
}
await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`)
console.log(`\nDone: ${generated} generated, ${unchanged} unchanged → ${manifestPath}`)
