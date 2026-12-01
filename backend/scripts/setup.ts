/**
 * Sherpa backend setup wizard.  Run from the repo root:  npm run setup
 *
 * Asks for each key one at a time (input is hidden), checks it against the real service immediately,
 * writes the repo-root .env correctly, and optionally records the lesson narration.
 * Re-run any time; it keeps what already works and only asks about what is missing or failing.
 */
import { spawn } from 'node:child_process'
import path from 'node:path'
import readline from 'node:readline'
import { fileURLToPath } from 'node:url'
import { GeminiLlm } from '../src/services/gemini'
import { readEnv, upsertEnv } from './envFile'

const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const repoRoot = path.resolve(backendDir, '..')
const ENV = path.join(repoRoot, '.env')
const TEMPLATE = path.join(repoRoot, '.env.example')

const green = (s: string) => `\x1b[32m${s}\x1b[0m`
const red = (s: string) => `\x1b[31m${s}\x1b[0m`
const bold = (s: string) => `\x1b[1m${s}\x1b[0m`

const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true })
let muted = false
let mutedPrompt = ''
// If input ends (window closed, Ctrl + C), stop cleanly instead of crashing.
rl.on('close', () => {
  console.log('\nSetup stopped. Nothing else was changed. Run  npm run setup  again any time.')
  process.exit(0)
})
const rlAny = rl as unknown as { _writeToOutput: (s: string) => void }
const origWrite = rlAny._writeToOutput.bind(rl)
// Hidden input: keep the question visible, show one * per typed/pasted character.
rlAny._writeToOutput = (s: string) => {
  if (!muted) return origWrite(s)
  if (s.includes('\n') || s.includes('\r')) return origWrite('\n')
  if (mutedPrompt && s.startsWith(mutedPrompt)) return origWrite(mutedPrompt + '*'.repeat(s.length - mutedPrompt.length))
  origWrite('*'.repeat(s.length))
}

function ask(question: string): Promise<string> {
  return new Promise((resolve) => rl.question(question, (a) => resolve(a.trim())))
}
async function askSecret(question: string): Promise<string> {
  const pending = ask(question) // prompt is written now, before masking starts
  mutedPrompt = question
  muted = true
  const answer = await pending
  muted = false
  mutedPrompt = ''
  // People often paste "ID,secret" rows or quoted values: keep the first token only.
  return answer.replace(/^["']|["']$/g, '').split(/[\s,]+/)[0] ?? ''
}
async function yes(question: string, def = true): Promise<boolean> {
  const a = (await ask(`${question} ${def ? '[Y/n]' : '[y/N]'} `)).toLowerCase()
  return a === '' ? def : a.startsWith('y')
}

type Voice = { voice_id: string; name: string; category?: string; labels?: Record<string, string> }

async function elevenVoices(key: string): Promise<Voice[] | string> {
  try {
    const r = await fetch('https://api.elevenlabs.io/v1/voices', { headers: { 'xi-api-key': key } })
    if (r.status === 401 || r.status === 403) return 'ElevenLabs rejected this key (check it was copied completely, and that it may read voices).'
    if (!r.ok) return `ElevenLabs returned HTTP ${r.status}.`
    return ((await r.json()) as { voices?: Voice[] }).voices ?? []
  } catch {
    return 'Could not reach ElevenLabs. Check your internet connection.'
  }
}

async function elevenTts(key: string, voiceId: string): Promise<string | null> {
  try {
    const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`, {
      method: 'POST',
      headers: { 'xi-api-key': key, 'content-type': 'application/json', accept: 'audio/mpeg' },
      body: JSON.stringify({ text: "Hi, I'm Ecto.", model_id: 'eleven_multilingual_v2' }),
    })
    if (r.ok) return null
    if (r.status === 401 || r.status === 403) return 'this key is not allowed to use Text to Speech.'
    if (r.status === 429) return 'the free monthly quota is used up.'
    return `voice test failed (HTTP ${r.status}); this voice may not be usable on your plan — pick a "premade" one.`
  } catch {
    return 'could not reach ElevenLabs.'
  }
}

async function setupElevenLabs(env: Record<string, string>): Promise<Record<string, string>> {
  console.log(`\n${bold('1) ElevenLabs — Ecto’s voice')}`)
  console.log('   Get a key: elevenlabs.io → left sidebar "MCP and API" (or Developers) → API Keys → Create key.')
  let key = env.ELEVENLABS_API_KEY ?? ''
  let voices = key ? await elevenVoices(key) : 'missing'
  if (typeof voices !== 'string') console.log(green('   ✓ Existing ElevenLabs key works.'))
  while (typeof voices === 'string') {
    if (voices !== 'missing') console.log(red(`   ✗ ${voices}`))
    key = await askSecret('   Paste your ElevenLabs API key (right-click to paste), then press Enter: ')
    if (!key) {
      if (await yes('   Skip ElevenLabs for now?', false)) return {}
      continue
    }
    voices = await elevenVoices(key)
  }
  if (typeof voices !== 'string') console.log(green(`   ✓ Key works. ${voices.length} voices available.`))

  const list = (voices as Voice[]).filter((v) => v.category === 'premade' || !v.category).slice(0, 15)
  const pick = list.length ? list : (voices as Voice[]).slice(0, 15)
  const current = env.ELEVENLABS_VOICE_ID
  const currentVoice = pick.find((v) => v.voice_id === current)
  if (currentVoice && (await yes(`   Keep the current voice (${currentVoice.name})?`))) {
    return { ELEVENLABS_API_KEY: key, ELEVENLABS_VOICE_ID: currentVoice.voice_id }
  }
  console.log('\n   Choose Ecto’s voice (you can listen to them on elevenlabs.io):')
  pick.forEach((v, i) => {
    const d = [v.labels?.gender, v.labels?.accent, v.labels?.description ?? v.labels?.descriptive].filter(Boolean).join(', ')
    console.log(`   ${String(i + 1).padStart(2)}. ${v.name.padEnd(18)} ${d}`)
  })
  for (;;) {
    const n = Number.parseInt(await ask(`   Type a number 1-${pick.length} and press Enter: `), 10)
    const v = pick[n - 1]
    if (!v) continue
    process.stdout.write(`   Testing "${v.name}"… `)
    const err = await elevenTts(key, v.voice_id)
    if (!err) {
      console.log(green('✓ works'))
      return { ELEVENLABS_API_KEY: key, ELEVENLABS_VOICE_ID: v.voice_id }
    }
    console.log(red(`✗ ${err}`))
  }
}

async function setupGemini(env: Record<string, string>): Promise<Record<string, string>> {
  console.log(`\n${bold('2) Live AI answers (temporary backup while AWS Bedrock is blocked)')}`)
  console.log('   Get a free key: aistudio.google.com → "Get API key" → Create API key.')
  if (!(await yes('   Set up the Gemini backup now?'))) return {}
  let key = env.GEMINI_API_KEY ?? ''
  for (;;) {
    if (!key) key = await askSecret('   Paste your Gemini API key, then press Enter: ')
    if (!key) return {}
    try {
      const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': key } })
      if (!r.ok) throw new Error(`Google rejected this key (HTTP ${r.status}).`)
      const names = (((await r.json()) as { models?: { name: string; supportedGenerationMethods?: string[] }[] }).models ?? [])
        .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
        .map((m) => m.name.replace(/^models\//, ''))
      const model =
        names.find((n) => /flash$/.test(n) && !/lite|image|tts|live|thinking/.test(n)) ??
        names.find((n) => /flash/.test(n) && !/image|tts|live/.test(n)) ??
        names[0]
      if (!model) throw new Error('No usable model found for this key.')
      process.stdout.write(`   Testing ${model}… `)
      const llm = new GeminiLlm({ apiKey: key, model, timeoutMs: 30_000 })
      const res = await llm.complete({ system: 'Reply with JSON only.', user: 'Return {"ok": true}', maxTokens: 30 })
      console.log(green(`✓ works (${res.latencyMs} ms)`))
      return { LLM_PROVIDER: 'gemini', GEMINI_API_KEY: key, GEMINI_MODEL: model }
    } catch (e) {
      console.log(red(`\n   ✗ ${(e as Error).message}`))
      key = ''
      if (!(await yes('   Try another key?'))) return {}
    }
  }
}

function run(cmd: string, extraEnv: Record<string, string>): Promise<number> {
  return new Promise((resolve) => {
    const child = spawn(cmd, { cwd: repoRoot, shell: true, stdio: 'inherit', env: { ...process.env, ...extraEnv } })
    child.on('exit', (code) => resolve(code ?? 1))
  })
}

console.log(bold('\nSherpa backend setup'))
console.log('Keys you paste are hidden and saved only to the .env file on this computer (never uploaded to GitHub).')

const env = readEnv(ENV)
const updates: Record<string, string> = { AWS_REGION: env.AWS_REGION || 'ap-south-1' }
Object.assign(updates, await setupElevenLabs(env))
Object.assign(updates, await setupGemini(env))
upsertEnv(ENV, updates, TEMPLATE)
console.log(green(`\n✓ Saved settings to ${ENV}`))

const merged = { ...env, ...updates }
if (merged.ELEVENLABS_API_KEY && merged.ELEVENLABS_VOICE_ID && (await yes('\n3) Record Ecto’s narration for all lesson steps now? (takes about a minute)'))) {
  const code = await run('npm run audio:pregen -w backend', merged)
  console.log(code === 0 ? green('✓ Narration recorded in content/audio/') : red('✗ Narration step failed — send a screenshot of the lines above.'))
}

console.log(`\n${bold('Done.')} Next:`)
console.log('  • Restart the server: in its window press Ctrl + C, then run  npm run dev:backend')
console.log('  • Check http://localhost:8787/api/health')
if (merged.ELEVENLABS_VOICE_ID) console.log('  • Upload narration:  git add content/audio  →  git commit -m "Ecto narration"  →  git push')
rl.removeAllListeners('close')
rl.close()
