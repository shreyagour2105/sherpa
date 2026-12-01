import { API_LIMITS } from '@sherpa/shared'
import cors from 'cors'
import express, { type ErrorRequestHandler } from 'express'
import { rateLimit } from 'express-rate-limit'
import type { ServerConfig } from './config'
import { createApiRouter } from './routes/api'
import { sendError } from './validation/http'

export function createApp(config: ServerConfig) {
  const app = express()
  app.disable('x-powered-by')
  app.set('trust proxy', 1)

  app.use(
    cors({
      origin: (origin, callback) => callback(null, !origin || config.corsOrigins.includes(origin)),
      methods: ['GET', 'POST'],
    }),
  )
  app.use(
    '/api',
    rateLimit({
      windowMs: 60_000,
      limit: 60,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      handler: (_req, res) => sendError(res, 'RATE_LIMITED', 'Too many requests. Please wait a moment and try again.'),
    }),
  )
  app.use(express.json({ limit: API_LIMITS.jsonBodyBytes }))
  app.use((_req, res, next) => {
    res.setTimeout(API_LIMITS.requestTimeoutMs, () => {
      if (!res.headersSent) sendError(res, 'UPSTREAM_TIMEOUT', 'The request took too long. Please try again.')
    })
    next()
  })

  app.use('/api', createApiRouter(config))
  app.use('/api', (_req, res) => sendError(res, 'NOT_FOUND', 'Unknown API route.'))

  const onError: ErrorRequestHandler = (err: { type?: string; status?: number }, _req, res, next) => {
    if (res.headersSent) return next(err)
    if (err.type === 'entity.too.large') return sendError(res, 'PAYLOAD_TOO_LARGE', 'Request body is too large.')
    if (err.type === 'entity.parse.failed') return sendError(res, 'BAD_REQUEST', 'Request body must be valid JSON.')
    console.error('[sherpa-api] unhandled error', err instanceof Error ? err.message : 'unknown')
    sendError(res, 'INTERNAL', 'Something went wrong on the server.')
  }
  app.use(onError)
  return app
}
