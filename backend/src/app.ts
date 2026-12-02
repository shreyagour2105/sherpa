import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { API_LIMITS, API_ROUTES } from '@sherpa/shared'
import cors from 'cors'
import express, { type ErrorRequestHandler } from 'express'
import { rateLimit } from 'express-rate-limit'
import type { ServerConfig } from './config'
import { loadContent } from './content/store'
import type { Deps } from './deps'
import { createLogger } from './lib/logger'
import { requestDeadline } from './middleware'
import { attachAuth } from './middleware/auth'
import { observabilityRequestObserver } from './observability/middleware'
import { createObservabilityStore } from './observability/store'
import { createApiRouter } from './routes/api'
import { observabilityRoutes } from './routes/observability'
import { AiDiagnostics, UsageGuard } from './services/aiReliability'
import { AudioCache } from './services/audioCache'
import { ElevenLabsClient } from './services/elevenlabs'
import { GithubReader } from './services/github'
import { GeminiLlm } from './services/gemini'
import { BedrockLlm, type LlmClient } from './services/llm'
import { CircuitBreaker, ConcurrencyLimiter, HourlyBudget, ResilientProviderChain, type ProviderEntry } from './services/resilience'
import { AppError, sendAppError, sendError } from './validation/http'

/** Lesson generation runs up to two model attempts, so it gets a longer deadline than other routes. */
const GENERATE_DEADLINE_MS = 60_000
const DEFAULT_FRONTEND_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'frontend', 'dist')

/** Basename of the checkout this server runs from — enough to spot a stale server from another copy. */
function workspaceName(): string {
  return path.basename(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')).slice(0, 64)
}

/** Builds real dependencies from configuration. Optional services are omitted when not configured. */
export async function buildDeps(config: ServerConfig): Promise<Deps> {
  const log = createLogger(config.logLevel)
  const content = await loadContent(config.contentDir)
  const { bedrock: b, elevenlabs: e, gemini: g, budget: bg } = config
  const ai = new AiDiagnostics()
  const usage = new UsageGuard({ perMinute: config.ai.perMinute, perDay: config.ai.perDay })
  const entries: ProviderEntry[] = []
  const seen = new Set<'gemini' | 'bedrock'>()
  for (const name of config.providerOrder) {
    if (seen.has(name)) continue
    seen.add(name)
    if (name === 'gemini' && g.configured) {
      if (ai.provider === 'none') ai.provider = 'gemini'
      entries.push({
        name: 'gemini',
        client: new GeminiLlm({
          apiKey: g.apiKey!,
          model: g.model,
          fallbackModel: g.fallbackModel,
          timeoutMs: config.ai.perCallTimeoutMs,
          maxAttempts: config.ai.maxAttempts,
          breakerThreshold: config.ai.breakerThreshold,
          breakerOpenMs: config.ai.breakerOpenMs,
          usage,
          diagnostics: ai,
          log,
        }),
        breaker: new CircuitBreaker({ failureThreshold: config.ai.breakerThreshold, cooldownMs: config.ai.breakerOpenMs }),
        limiter: new ConcurrencyLimiter(bg.maxConcurrentLlm),
      })
    } else if (name === 'bedrock' && config.integrations.bedrock) {
      if (ai.provider === 'none') ai.provider = 'bedrock'
      entries.push({
        name: 'bedrock',
        client: new BedrockLlm(b.region!, b.modelId!, Math.min(b.timeoutMs, config.ai.perCallTimeoutMs), { usage, diagnostics: ai }),
        breaker: new CircuitBreaker({ failureThreshold: config.ai.breakerThreshold, cooldownMs: config.ai.breakerOpenMs }),
        limiter: new ConcurrencyLimiter(bg.maxConcurrentLlm),
      })
    }
  }
  const llm: LlmClient | undefined = entries.length > 0 ? new ResilientProviderChain(entries) : undefined
  const budget = new HourlyBudget({ maxRequestsPerHour: bg.maxRequestsPerHour, maxTokensPerHour: bg.maxTokensPerHour })
  return {
    config,
    log,
    content,
    observability: await createObservabilityStore(config, log),
    runtimeAudio: new AudioCache(path.join(tmpdir(), 'sherpa-tts-cache')),
    llm,
    budget,
    voice: config.integrations.elevenlabs
      ? new ElevenLabsClient({ apiKey: e.apiKey!, voiceId: e.voiceId!, ttsModel: e.ttsModel, sttModel: e.sttModel, timeoutMs: e.timeoutMs })
      : undefined,
    github: config.github.tourEnabled ? new GithubReader(config.github.token) : undefined,
    generated: new Map(),
    ai,
    instance: { startedAt: new Date().toISOString(), workspace: workspaceName() },
  }
}

function limiter(perWindow: number, windowMs = 60_000) {
  return rateLimit({
    windowMs,
    limit: perWindow,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, res) => sendError(res, 'RATE_LIMITED', 'Too many requests. Please wait a moment and try again.'),
  })
}

export function createApp(d: Deps) {
  const { config, log } = d
  const app = express()
  app.disable('x-powered-by')
  if (config.trustProxy) app.set('trust proxy', 1)

  // Method, path, status and timing only: never bodies, query strings or headers.
  app.use((req, res, next) => {
    const id = randomUUID()
    const started = Date.now()
    res.setHeader('x-request-id', id)
    res.on('finish', () => {
      if (req.path !== API_ROUTES.health.path) {
        log.info({ id, method: req.method, path: req.path, status: res.statusCode, ms: Date.now() - started }, 'request')
      }
    })
    next()
  })

  // Real traffic capture: every request except the dashboard's own polling routes.
  app.use(observabilityRequestObserver(d))

  app.use((req, res, next) => {
    const host = req.get('host')
    const sameOrigin = host ? `${req.protocol}://${host}` : undefined
    return cors({
      origin: (origin, callback) => callback(null, !origin || config.corsOrigins.includes(origin) || (sameOrigin !== undefined && origin === sameOrigin)),
      methods: ['GET', 'POST'],
      exposedHeaders: ['X-Sherpa-Source', 'x-request-id'],
    })(req, res, next)
  })

  // Pre-generated lesson narration referenced by `step.audioUrl` (/audio/<lessonId>/<stepId>.mp3).
  app.use('/audio', express.static(path.join(d.content.dir, 'audio'), { maxAge: '1h', index: false, dotfiles: 'ignore' }))

  // Mount before the general API limiter: dashboard polling must not consume the learner budget,
  // and these routes are excluded from traffic metrics by the observer above. The page-view
  // route parses its own small JSON body so the rest of the API keeps limiter-before-parser order.
  app.use('/api', observabilityRoutes(d))
  app.use('/api', limiter(60))
  app.use([API_ROUTES.generateLesson.path, '/api/tutor', API_ROUTES.githubTour.path], limiter(20), limiter(120, 60 * 60_000))
  app.use('/api/voice', limiter(30), limiter(120, 60 * 60_000))
  app.use(express.json({ limit: API_LIMITS.jsonBodyBytes }))
  const normal = requestDeadline(API_LIMITS.requestTimeoutMs)
  const long = requestDeadline(GENERATE_DEADLINE_MS)
  app.use('/api', (req, res, next) => (req.originalUrl.startsWith(API_ROUTES.generateLesson.path) ? long : normal)(req, res, next))

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('X-Frame-Options', 'DENY')
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
    res.setHeader('Permissions-Policy', 'camera=(), geolocation=(), microphone=(self)')
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups')
    next()
  })

  app.use('/api', attachAuth(config))
  app.use('/api', createApiRouter(d))
  app.use('/api', (_req, res) => sendError(res, 'NOT_FOUND', 'Unknown API route.'))

  const frontendDir = config.frontendDir ?? DEFAULT_FRONTEND_DIR
  const indexHtml = path.join(frontendDir, 'index.html')
  if (existsSync(indexHtml)) {
    app.use('/assets', express.static(path.join(frontendDir, 'assets'), { maxAge: '1y', immutable: true, index: false, dotfiles: 'ignore' }))
    app.use('/assets', (_req, res) => res.status(404).end())
    app.use(express.static(frontendDir, { maxAge: '1h', index: false, dotfiles: 'ignore' }))
    app.get(/.*/, (req, res) => {
      if (path.extname(req.path)) return void res.status(404).end()
      res.setHeader('cache-control', 'no-cache')
      res.sendFile(indexHtml)
    })
  }

  const onError: ErrorRequestHandler = (err: { type?: string; name?: string; code?: string; message?: string }, _req, res, next) => {
    if (res.headersSent) return next(err)
    if (err instanceof AppError) return sendAppError(res, err)
    if (err.type === 'entity.too.large') return sendError(res, 'PAYLOAD_TOO_LARGE', 'Request body is too large.')
    if (err.type === 'entity.parse.failed') return sendError(res, 'BAD_REQUEST', 'Request body must be valid JSON.')
    if (err.name === 'MulterError') {
      return err.code === 'LIMIT_FILE_SIZE'
        ? sendError(res, 'PAYLOAD_TOO_LARGE', 'Audio recording is too large (max 2 MB).')
        : sendError(res, 'BAD_REQUEST', 'Audio upload was rejected.')
    }
    log.error({ name: err.name, message: err.message }, 'unhandled error')
    sendError(res, 'INTERNAL', 'Something went wrong on the server.')
  }
  app.use(onError)
  return app
}
