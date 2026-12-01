/**
 * TEMPORARY backup provider check (use only while Bedrock is blocked).
 * Lists Gemini models your key can use, then runs a real call and prints latency.
 * Usage: npm run check:gemini -w backend
 */
import '../src/env'
import { loadConfig } from '../src/config'
import { GeminiLlm } from '../src/services/gemini'

const { gemini } = loadConfig()
const key = gemini.apiKey
if (!key) {
  console.log('✗ GEMINI_API_KEY is not set in .env')
  process.exit(1)
}

const list = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=100', { headers: { 'x-goog-api-key': key } })
if (!list.ok) {
  console.log(`✗ Could not list models (HTTP ${list.status}). Check that GEMINI_API_KEY is correct.`)
  process.exit(1)
}
const models = ((await list.json()) as { models?: { name: string; supportedGenerationMethods?: string[] }[] }).models ?? []
const usable = models.filter((m) => m.supportedGenerationMethods?.includes('generateContent')).map((m) => m.name.replace(/^models\//, ''))
console.log(`✓ Key works. ${usable.length} models support generateContent, e.g.:`)
for (const m of usable.filter((m) => /flash/.test(m)).slice(0, 12)) console.log(`      ${m}`)
if (!usable.includes(gemini.model)) {
  console.log(`✗ GEMINI_MODEL "${gemini.model}" is not in that list. Set GEMINI_MODEL in .env to one of the names above.`)
  process.exit(1)
}

const llm = new GeminiLlm({ apiKey: key, model: gemini.model, timeoutMs: 30_000 })
const times: number[] = []
for (let i = 0; i < 3; i++) {
  const r = await llm.complete({ system: 'Reply with a JSON object only.', user: 'Return {"ok": true, "word": "<one word describing CAD extrusion>"}', maxTokens: 60 })
  times.push(r.latencyMs)
  if (i === 0) console.log(`✓ Inference OK with ${gemini.model}: ${r.text.trim().slice(0, 120)}`)
}
times.sort((a, b) => a - b)
console.log(`✓ Latency over 3 small calls: min ${times[0]} ms, median ${times[1]} ms, max ${times[2]} ms`)
console.log('\nTo use it, set LLM_PROVIDER=gemini in .env and restart the server.')
