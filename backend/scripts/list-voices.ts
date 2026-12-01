/**
 * Lists the ElevenLabs voices your API key can use, with their Voice IDs.
 * Usage: npm run list:voices -w backend   (needs ELEVENLABS_API_KEY in .env)
 */
import '../src/env'
import { loadConfig } from '../src/config'

const key = loadConfig().elevenlabs.apiKey
if (!key) {
  console.log('✗ Put ELEVENLABS_API_KEY in .env first')
  process.exit(1)
}
const res = await fetch('https://api.elevenlabs.io/v1/voices', { headers: { 'xi-api-key': key } })
if (!res.ok) {
  console.log(`✗ ElevenLabs refused the request (HTTP ${res.status}). Check ELEVENLABS_API_KEY and that it allows reading voices.`)
  process.exit(1)
}
const { voices = [] } = (await res.json()) as { voices?: { voice_id: string; name: string; category?: string; labels?: Record<string, string> }[] }
console.log(`✓ ${voices.length} voices available. Copy one Voice ID into ELEVENLABS_VOICE_ID in .env:\n`)
console.log('VOICE ID                  NAME                 TYPE        DESCRIPTION')
for (const v of voices) {
  const desc = [v.labels?.gender, v.labels?.accent, v.labels?.description ?? v.labels?.descriptive].filter(Boolean).join(', ')
  console.log(`${v.voice_id.padEnd(26)}${v.name.slice(0, 20).padEnd(21)}${(v.category ?? '').padEnd(12)}${desc}`)
}
console.log('\nTip: "premade" voices are the safest choice on the free plan.')
