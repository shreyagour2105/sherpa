import { createHmac } from 'node:crypto'
import type { Request, RequestHandler } from 'express'
import type { Deps } from '../deps'

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi

/**
 * Paths only: query strings are dropped and high-cardinality identifiers are folded
 * so the endpoint table stays useful without leaking search terms or tokens.
 */
export function normalizePath(raw: string): string {
  const withoutQuery = raw.split('?')[0] || '/'
  const rooted = withoutQuery.startsWith('/') ? withoutQuery : `/${withoutQuery}`
  const normalized = rooted
    .split('/')
    .map((segment) => {
      if (!segment) return segment
      const uuidFolded = segment.replace(UUID, ':id')
      if (uuidFolded !== segment) return uuidFolded
      if (/^\d{4,}$/.test(segment)) return ':n'
      if (/^[A-Fa-f0-9]{32,}$/.test(segment)) return ':token'
      return segment
    })
    .join('/')
  return normalized.slice(0, 200)
}

/**
 * Anonymous session key. Uses the app's per-browser visitor id when present,
 * otherwise a one-way HMAC of IP + user agent. The raw values are never stored.
 */
export function sessionKey(req: Request, salt: string): string {
  const visitor = req.get('x-sherpa-visitor')?.trim()
  const usableVisitor = visitor && /^[A-Za-z0-9_-]{8,128}$/.test(visitor) ? visitor : null
  const raw = usableVisitor
    ? `visitor:${usableVisitor}`
    : `ip:${req.ip ?? req.socket.remoteAddress ?? 'unknown'}|ua:${(req.get('user-agent') ?? '').slice(0, 300)}`
  return createHmac('sha256', salt).update(raw).digest('hex').slice(0, 24)
}

const PAGE_PATTERNS = [
  /^\/$/,
  /^\/courses(?:\/[A-Za-z0-9._%-]{1,100})?$/,
  /^\/learn\/[A-Za-z0-9._%-]{1,100}$/,
  /^\/lessons\/[A-Za-z0-9._%-]{1,100}$/,
  /^\/generate$/,
  /^\/about$/,
]

/** Accepts only known learner-app pages. Admin routes and API calls are never page views. */
export function trackablePagePath(value: string): string | null {
  const clean = value.split('?')[0]?.trim() ?? ''
  if (!clean.startsWith('/')) return null
  const path = clean.length > 1 ? clean.replace(/\/+$/, '') : clean
  if (path.startsWith('/admin') || path.startsWith('/api')) return null
  return PAGE_PATTERNS.some((pattern) => pattern.test(path)) ? path.slice(0, 200) : null
}

/**
 * Instruments every real HTTP request. Its own dashboard routes are excluded from
 * application traffic, so polling can never inflate the numbers it displays.
 */
export function observabilityRequestObserver(d: Deps): RequestHandler {
  return (req, res, next) => {
    if (!d.config.observability.enabled) return next()
    const rawPath = req.originalUrl || req.url
    const path = normalizePath(rawPath)
    // The dashboard's own polling and the page-view beacon are not application traffic.
    if (path.startsWith('/api/observability')) return next()
    // Browser CORS preflight is transport overhead, not learner activity.
    if (req.method === 'OPTIONS') return next()

    const started = process.hrtime.bigint()
    const session = sessionKey(req, d.config.observability.sessionSalt)
    res.on('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - started) / 1_000_000
      d.observability.record({
        at: Date.now(),
        kind: 'request',
        method: req.method.slice(0, 10),
        path,
        status: res.statusCode,
        durationMs: Number.isFinite(durationMs) ? durationMs : null,
        session,
      })
    })
    next()
  }
}
