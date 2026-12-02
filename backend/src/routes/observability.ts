import { createHash, timingSafeEqual } from 'node:crypto'
import { API_LIMITS, OBSERVABILITY_LIMITS, OBSERVABILITY_ROUTES, PageViewRequestSchema } from '@sherpa/shared'
import express, { Router, type RequestHandler } from 'express'
import { rateLimit } from 'express-rate-limit'
import type { Deps } from '../deps'
import { sessionKey, trackablePagePath } from '../observability/middleware'
import { sendError, validateBody } from '../validation/http'

const obsLimiter = (perMinute: number) =>
  rateLimit({
    windowMs: 60_000,
    limit: perMinute,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, res) => sendError(res, 'RATE_LIMITED', 'Too many observability requests. Please wait a moment.'),
  })

function constantTimeEqual(a: string, b: string): boolean {
  const left = createHash('sha256').update(a).digest()
  const right = createHash('sha256').update(b).digest()
  try {
    return timingSafeEqual(left, right)
  } catch {
    return false
  }
}

/** Bearer-token guard. The token never ships in the frontend bundle; operators set it on the server. */
export function requireObservabilityToken(d: Deps): RequestHandler {
  return (req, res, next) => {
    if (!d.config.observability.enabled) {
      return sendError(res, 'OBSERVABILITY_DISABLED', 'Application observability is disabled on this server.')
    }
    const expected = d.config.observability.adminToken
    if (!expected) {
      return sendError(
        res,
        'OBSERVABILITY_DISABLED',
        'The observability dashboard is not configured. Set OBSERVABILITY_ADMIN_TOKEN (16+ characters) on the server.',
      )
    }
    const match = /^Bearer\s+(.+)$/i.exec(req.get('authorization') ?? '')
    if (!match || !constantTimeEqual(match[1] ?? '', expected)) {
      res.setHeader('www-authenticate', 'Bearer realm="sherpa-observability"')
      return sendError(res, 'UNAUTHORIZED', 'A valid observability access token is required.')
    }
    next()
  }
}

export function observabilityRoutes(d: Deps): Router {
  const router = Router()
  const overviewLimit = obsLimiter(120)
  const pageViewLimit = obsLimiter(120)

  /**
   * Anonymous page-view beacon. It is recorded as a page view, never as an HTTP request,
   * and explicitly rejects admin/API paths so monitoring cannot observe itself as traffic.
   */
  router.post(
    OBSERVABILITY_ROUTES.pageView.path.replace(/^\/api/, ''),
    pageViewLimit,
    // Parse only this public beacon body; the rest of the API keeps its limiter-before-parser order.
    express.json({ limit: API_LIMITS.jsonBodyBytes }),
    validateBody(PageViewRequestSchema),
    (req, res) => {
      const path = trackablePagePath(req.body.path)
      if (!path) return sendError(res, 'VALIDATION_FAILED', 'Unsupported page path.')
      d.observability.record({
        at: Date.now(),
        kind: 'pageview',
        method: 'GET',
        path,
        status: null,
        durationMs: null,
        session: sessionKey(req, d.config.observability.sessionSalt),
      })
      res.setHeader('cache-control', 'no-store')
      res.status(204).end()
    },
  )

  router.get(
    OBSERVABILITY_ROUTES.overview.path.replace(/^\/api/, ''),
    overviewLimit,
    requireObservabilityToken(d),
    (req, res) => {
      const requested = typeof req.query.window === 'string' ? Number.parseInt(req.query.window, 10) : Number.NaN
      const window = Number.isFinite(requested)
        ? Math.min(OBSERVABILITY_LIMITS.maxWindowMinutes, Math.max(OBSERVABILITY_LIMITS.minWindowMinutes, requested))
        : 15
      res.setHeader('cache-control', 'no-store')
      res.setHeader('pragma', 'no-cache')
      res.setHeader('vary', 'Authorization')
      res.json(d.observability.overview(window))
    },
  )

  return router
}
