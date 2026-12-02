import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { ObservabilityOverviewSchema } from '@sherpa/shared'
import pino from 'pino'
import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { normalizePath, sessionKey, trackablePagePath } from '../src/observability/middleware'
import { ObservabilityStore, percentile } from '../src/observability/store'
import { makeApp, TEST_OBS_SALT, TEST_OBS_TOKEN } from './helpers'

const log = pino({ level: 'silent' })
const tempDir = () => mkdtempSync(path.join(tmpdir(), 'sherpa-obs-test-'))

function storeAt(now: () => number, overrides: { maxEvents?: number; retentionDays?: number } = {}) {
  return new ObservabilityStore({
    dir: tempDir(),
    log,
    retentionDays: overrides.retentionDays ?? 7,
    maxEvents: overrides.maxEvents ?? 1_000,
    enabled: true,
    now,
  })
}

const DAY = 86_400_000

describe('observability aggregation', () => {
  it('computes real totals, error rate, exact percentiles, endpoints and active sessions', async () => {
    const now = Date.UTC(2026, 11, 2, 12, 0, 30)
    const clock = () => now
    const store = storeAt(clock)
    await store.init()
    const base = now - 10_000
    const requests: [string, number, number, string][] = [
      ['/api/health', 200, 10, 'session-a'],
      ['/api/health', 500, 20, 'session-b'],
      ['/api/health', 200, 30, 'session-a'],
      ['/api/lessons/:id', 404, 40, 'session-a'],
      ['/api/lessons/:id', 200, 100, 'session-b'],
    ]
    requests.forEach(([eventPath, status, durationMs, session], index) => {
      store.record({ at: base + index * 100, kind: 'request', method: 'GET', path: eventPath, status, durationMs, session })
    })
    store.record({ at: now - 5_000, kind: 'pageview', method: 'GET', path: '/courses', status: null, durationMs: null, session: 'session-c' })

    const overview = store.overview(15, now)
    expect(ObservabilityOverviewSchema.parse(overview)).toEqual(overview)
    expect(overview.requests).toMatchObject({ total: 5, failed: 2, clientErrors: 1, serverErrors: 1, errorRate: 0.4, perMinute: 0.33 })
    expect(overview.pageViews).toEqual({ total: 1, perMinute: 0.07 })
    expect(overview.latency).toEqual({ avgMs: 40, p50Ms: 30, p95Ms: 100, p99Ms: 100, maxMs: 100 })
    expect(overview.active).toEqual({ windowMinutes: 5, sessions: 3 })
    expect(overview.series).toHaveLength(15)
    const latest = overview.series.at(-1)
    expect(latest).toMatchObject({ requests: 5, failed: 2, pageViews: 1, avgMs: 40, p95Ms: 100 })
    expect(overview.recentErrors).toHaveLength(2)
    expect(overview.recentErrors[0]?.at).toBe(new Date(base + 300).toISOString())
    expect(overview.endpoints[0]).toMatchObject({ method: 'GET', path: '/api/health', requests: 3, failed: 1, avgMs: 20, p95Ms: 30 })
    expect(overview.endpoints[1]).toMatchObject({ method: 'GET', path: '/api/lessons/:id', requests: 2, failed: 1, avgMs: 70, p95Ms: 100 })
    expect(overview.retention).toMatchObject({ events: 6, storage: 'jsonl', persistenceHealthy: true })
  })

  it('returns honest nulls when there is no traffic', () => {
    const now = Date.UTC(2026, 11, 2, 12, 0, 0)
    const store = storeAt(() => now)
    const overview = store.overview(5, now)
    expect(overview.requests.errorRate).toBeNull()
    expect(overview.latency).toMatchObject({ avgMs: null, p50Ms: null, p95Ms: null, p99Ms: null, maxMs: null })
    expect(overview.active.sessions).toBe(0)
    expect(overview.retention.since).toBeNull()
    expect(overview.series).toHaveLength(5)
  })

  it('uses exact nearest-rank percentiles', () => {
    expect(percentile([], 0.95)).toBeNull()
    expect(percentile([10], 0.95)).toBe(10)
    expect(percentile([10, 20, 30, 40, 100], 0.95)).toBe(100)
    expect(percentile([10, 20, 30, 40, 100], 0.5)).toBe(30)
    expect(percentile([10, 20, 30, 40, 100], 0.99)).toBe(100)
  })
})

describe('observability persistence', () => {
  it('reloads genuine events from the append-only log after a restart', async () => {
    const now = Date.UTC(2026, 11, 2, 12, 0, 0)
    const dir = tempDir()
    const first = new ObservabilityStore({ dir, log, retentionDays: 7, maxEvents: 1_000, enabled: true, now: () => now })
    await first.init()
    first.record({ at: now - 2_000, kind: 'request', method: 'GET', path: '/api/health', status: 200, durationMs: 12, session: 'persisted-a' })
    first.record({ at: now - 1_000, kind: 'request', method: 'POST', path: '/api/tutor/ask', status: 503, durationMs: 80, session: 'persisted-b' })
    await first.flush()

    const reopened = new ObservabilityStore({ dir, log, retentionDays: 7, maxEvents: 1_000, enabled: true, now: () => now })
    await reopened.init()
    const overview = reopened.overview(15, now)
    expect(overview.requests.total).toBe(2)
    expect(overview.requests.failed).toBe(1)
    expect(overview.latency.p95Ms).toBe(80)
    expect(overview.active.sessions).toBe(2)
    expect(overview.retention.events).toBe(2)
    expect(overview.retention.persistenceHealthy).toBe(true)
  })

  it('drops events beyond the retention window instead of reporting stale data', async () => {
    let clock = Date.UTC(2026, 11, 2, 12, 0, 0)
    const store = storeAt(() => clock)
    await store.init()
    store.record({ at: clock - 8 * DAY, kind: 'request', method: 'GET', path: '/stale', status: 200, durationMs: 10, session: 'old' })
    store.record({ at: clock, kind: 'request', method: 'GET', path: '/api/health', status: 200, durationMs: 10, session: 'new' })
    clock += 1_000
    const overview = store.overview(15, clock)
    expect(overview.requests.total).toBe(1)
    expect(overview.retention.events).toBe(1)
    expect(overview.endpoints.map((endpoint) => endpoint.path)).toEqual(['/api/health'])
  })
})

describe('observability privacy helpers', () => {
  it('drops query strings and folds high-cardinality identifiers', () => {
    expect(normalizePath('/api/lessons/123e4567-e89b-12d3-a456-426614174000?token=secret')).toBe('/api/lessons/:id')
    expect(normalizePath('/api/items/123456')).toBe('/api/items/:n')
    expect(normalizePath('/api/items/abcdef0123456789abcdef0123456789')).toBe('/api/items/:token')
    expect(normalizePath('/courses?q=private')).toBe('/courses')
    const hashed = sessionKey({ get: () => 'visitor-alpha-123', ip: '10.0.0.1', socket: {} } as never, TEST_OBS_SALT)
    expect(hashed).not.toContain('visitor-alpha-123')
    expect(hashed).toHaveLength(24)
    const other = sessionKey({ get: () => 'visitor-beta-456', ip: '10.0.0.1', socket: {} } as never, TEST_OBS_SALT)
    expect(other).not.toBe(hashed)
  })

  it('accepts only known learner pages as page views', () => {
    expect(trackablePagePath('/')).toBe('/')
    expect(trackablePagePath('/courses/cad')).toBe('/courses/cad')
    expect(trackablePagePath('/learn/cad-orientation')).toBe('/learn/cad-orientation')
    expect(trackablePagePath('/courses/')).toBe('/courses')
    expect(trackablePagePath('/admin/observability')).toBeNull()
    expect(trackablePagePath('/api/health')).toBeNull()
    expect(trackablePagePath('/not-a-page')).toBeNull()
    expect(trackablePagePath('https://evil.example/')).toBeNull()
  })
})

describe('observability API', () => {
  it('records real requests and page views but excludes its own polling and ingestion', async () => {
    const { app } = await makeApp()
    await request(app).get('/api/health').set('x-sherpa-visitor', 'visitor-alpha-123')
    await request(app).get('/api/health').set('x-sherpa-visitor', 'visitor-beta-456')
    await request(app).get('/api/lessons/cad-orientation').set('x-sherpa-visitor', 'visitor-alpha-123')
    await request(app).get('/api/does-not-exist').set('x-sherpa-visitor', 'visitor-beta-456')

    const first = await request(app)
      .get('/api/observability/overview?window=15')
      .set('authorization', `Bearer ${TEST_OBS_TOKEN}`)
    expect(first.status).toBe(200)
    expect(first.headers['cache-control']).toBe('no-store')
    const body = ObservabilityOverviewSchema.parse(first.body)
    expect(body.requests).toMatchObject({ total: 4, failed: 1, clientErrors: 1, serverErrors: 0, errorRate: 0.25 })
    expect(body.active.sessions).toBe(2)
    expect(body.endpoints.some((endpoint) => endpoint.path === '/api/does-not-exist' && endpoint.failed === 1)).toBe(true)

    // The overview call above must not count itself.
    const second = await request(app)
      .get('/api/observability/overview?window=15')
      .set('authorization', `Bearer ${TEST_OBS_TOKEN}`)
    expect(ObservabilityOverviewSchema.parse(second.body).requests.total).toBe(4)

    await request(app)
      .post('/api/observability/pageview')
      .set('x-sherpa-visitor', 'visitor-gamma-789')
      .send({ path: '/courses' })
      .expect(204)

    const third = await request(app)
      .get('/api/observability/overview?window=15')
      .set('authorization', `Bearer ${TEST_OBS_TOKEN}`)
    const after = ObservabilityOverviewSchema.parse(third.body)
    expect(after.requests.total).toBe(4)
    expect(after.pageViews.total).toBe(1)
    expect(after.active.sessions).toBe(3)
    expect(after.recentActivity.some((event) => event.kind === 'pageview' && event.path === '/courses')).toBe(true)
  })

  it('requires a bearer token and refuses to expose a dashboard with no configured token', async () => {
    const { app } = await makeApp()
    expect((await request(app).get('/api/observability/overview')).status).toBe(401)
    expect((await request(app).get('/api/observability/overview').set('authorization', 'Bearer wrong-token-long-enough')).status).toBe(401)
    expect(
      (await request(app).get('/api/observability/overview').set('authorization', `Bearer ${TEST_OBS_TOKEN}`)).status,
    ).toBe(200)

    const disabled = await makeApp({ env: { OBSERVABILITY_ADMIN_TOKEN: '' } })
    const res = await request(disabled.app)
      .get('/api/observability/overview')
      .set('authorization', `Bearer ${TEST_OBS_TOKEN}`)
    expect(res.status).toBe(503)
    expect(res.body.error.code).toBe('OBSERVABILITY_DISABLED')
  })

  it('rejects monitoring and unknown paths as page views', async () => {
    const { app } = await makeApp()
    for (const invalid of ['/admin/observability', '/api/health', 'https://evil.example', '/not-a-page']) {
      const res = await request(app).post('/api/observability/pageview').send({ path: invalid })
      expect(res.status).toBe(422)
      expect(res.body.error.code).toBe('VALIDATION_FAILED')
    }
    await request(app).post('/api/observability/pageview').send({ path: '/courses/arduino' }).expect(204)
    const overview = await request(app)
      .get('/api/observability/overview')
      .set('authorization', `Bearer ${TEST_OBS_TOKEN}`)
    expect(ObservabilityOverviewSchema.parse(overview.body).pageViews.total).toBe(1)
  })
})
