import './env'
import { buildDeps, createApp } from './app'
import { loadConfig } from './config'

const config = loadConfig()
const deps = await buildDeps(config)
const { log } = deps

log.info(
  {
    lessons: deps.content.lessons.size,
    narrationClips: deps.content.audio ? Object.keys(deps.content.audio.clips).length : 0,
    ai: deps.llm?.modelId ?? 'none',
    elevenlabs: Boolean(deps.voice),
    githubTour: Boolean(deps.github),
    observability: !config.observability.enabled ? 'disabled' : config.observability.adminToken ? 'dashboard enabled' : 'recording only',
  },
  'content loaded',
)
if (deps.llm && config.llmProvider === 'gemini') {
  log.warn(`TEMPORARY BACKUP AI PROVIDER IN USE: ${deps.llm.modelId}. Switch back to Bedrock (LLM_PROVIDER=bedrock) once AWS access works.`)
}
if (!deps.llm) log.warn('No AI provider configured (Bedrock: AWS_REGION / BEDROCK_MODEL_ID): AI routes serve labelled fallbacks')
if (!deps.voice) log.warn('ElevenLabs not configured (ELEVENLABS_API_KEY / ELEVENLABS_VOICE_ID): only pre-generated narration plays')
if (config.observability.enabled && !config.observability.adminToken) {
  log.warn('Observability dashboard disabled: set OBSERVABILITY_ADMIN_TOKEN (16+ characters). Traffic is still recorded.')
}

const server = createApp(deps).listen(config.port, '0.0.0.0', () => {
  console.log(`[sherpa-api] listening on http://0.0.0.0:${config.port}`)
})

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    server.close(() => process.exit(0))
    setTimeout(() => process.exit(1), 5_000).unref()
  })
}
