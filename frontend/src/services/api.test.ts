import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getObservabilityOverview, recordPageView } from './api'

const emptyOverview = {
  generatedAt: new Date(0).toISOString(),
  windowMinutes: 15,
  requests: { total: 0, failed: 0, clientErrors: 0, serverErrors: 0, errorRate: null, perMinute: 0 },
  pageViews: { total: 0, perMinute: 0 },
  latency: { avgMs: null, p50Ms: null, p95Ms: null, p99Ms: null, maxMs: null },
  active: { windowMinutes: 5, sessions: 0 },
  series: [],
  endpoints: [],
  recentErrors: [],
  recentActivity: [],
  retention: { since: null, events: 0, storage: 'jsonl' as const, persistenceHealthy: true },
}

describe('observability client', () => {
  beforeEach(() => {
    window.localStorage.clear()
    window.sessionStorage.clear()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('sends the bearer token and a stable anonymous visitor id', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(emptyOverview), { status: 200, headers: { 'content-type': 'application/json' } }))
    vi.stubGlobal('fetch', fetchMock)

    const overview = await getObservabilityOverview(15, 'operator-token-123')
    expect(overview.requests.total).toBe(0)

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toContain('/api/observability/overview?window=15')
    const headers = new Headers(init.headers)
    expect(headers.get('authorization')).toBe('Bearer operator-token-123')
    const visitor = headers.get('x-sherpa-visitor')
    expect(visitor).toMatch(/^[a-f0-9]{32}$/)
    expect(window.localStorage.getItem('sherpa.visitor.v1')).toBe(visitor)
  })

  it('surfaces a rejected token as a normal API error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'A valid observability access token is required.', retryable: false } }), {
            status: 401,
            headers: { 'content-type': 'application/json' },
          }),
      ),
    )
    await expect(getObservabilityOverview(15, 'wrong-token')).rejects.toMatchObject({ code: 'UNAUTHORIZED' })
  })

  it('sends page views without the operator token', async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', fetchMock)
    recordPageView('/courses')
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toContain('/api/observability/pageview')
    expect((init.headers as Headers).get('authorization')).toBeNull()
    expect((init.headers as Headers).get('x-sherpa-visitor')).toMatch(/^[a-f0-9]{32}$/)
    expect(init.body).toBe(JSON.stringify({ path: '/courses' }))
  })
})
