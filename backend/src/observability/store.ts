import { appendFile, mkdir, readdir, readFile, unlink } from 'node:fs/promises'
import path from 'node:path'
import { OBSERVABILITY_LIMITS, type ObservabilityOverview } from '@sherpa/shared'
import type { Logger } from '../lib/logger'
import type { ServerConfig } from '../config'

const MINUTE = 60_000
const DAY = 86_400_000
const RECENT_ACTIVITY = 50
const RECENT_ERRORS = 50

export type ObservabilityEventKind = 'request' | 'pageview'

/** A single genuine request or page view. Bodies, query strings and raw IPs are never stored. */
export interface ObservabilityEvent {
  /** Completion time, epoch milliseconds. */
  at: number
  kind: ObservabilityEventKind
  method: string
  path: string
  status: number | null
  durationMs: number | null
  /** Anonymous, salted HMAC of the browser/device key (never the raw key). */
  session: string
}

interface EndpointBucket {
  method: string
  path: string
  requests: number
  failed: number
  durations: number[]
}

interface MinuteBucket {
  start: number
  requests: number
  failed: number
  clientErrors: number
  serverErrors: number
  pageViews: number
  durations: number[]
  sessions: Set<string>
  endpoints: Map<string, EndpointBucket>
}

interface PersistedEvent {
  t: number
  k: 'r' | 'p'
  m: string
  p: string
  s: number | null
  d: number | null
  v: string
}

export interface ObservabilityStoreOptions {
  dir: string
  log: Logger
  retentionDays: number
  maxEvents: number
  enabled: boolean
  /** Injectable clock for deterministic tests. */
  now?: () => number
}

const round = (n: number, digits = 1) => {
  const f = 10 ** digits
  return Math.round(n * f) / f
}

/** Nearest-rank percentile; exact (not an estimate) for the retained durations. */
export function percentile(values: number[], p: number): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1))
  return round(sorted[index] ?? 0)
}

const average = (values: number[]): number | null =>
  values.length === 0 ? null : round(values.reduce((sum, n) => sum + n, 0) / values.length)

const alignMinute = (ms: number) => Math.floor(ms / MINUTE) * MINUTE

const validStatus = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 599
const validDuration = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0

/**
 * File-backed, append-only observability store with an in-memory rolling aggregation.
 * Events survive restarts; metrics are always derived from recorded events.
 */
export class ObservabilityStore {
  private readonly dir: string
  private readonly log: Logger
  private readonly retentionDays: number
  private readonly maxEvents: number
  private readonly enabled: boolean
  private readonly now: () => number
  private readonly buckets = new Map<number, MinuteBucket>()
  private recentAll: ObservabilityEvent[] = []
  private recentErrors: ObservabilityEvent[] = []
  private eventCount = 0
  private writeFailures = 0
  private writeErrorLogged = false
  private writeChain: Promise<void> = Promise.resolve()

  constructor(options: ObservabilityStoreOptions) {
    this.dir = options.dir
    this.log = options.log
    this.retentionDays = options.retentionDays
    this.maxEvents = options.maxEvents
    this.enabled = options.enabled
    this.now = options.now ?? Date.now
  }

  /** Loads retained events from disk. Never throws: a bad log degrades to in-memory metrics. */
  async init(): Promise<void> {
    if (!this.enabled) return
    try {
      await mkdir(this.dir, { recursive: true })
    } catch (error) {
      this.noteWriteFailure(error, 'observability directory is not writable; metrics are in memory only')
      return
    }

    const now = this.now()
    const cutoff = now - this.retentionDays * DAY
    let files: string[]
    try {
      files = (await readdir(this.dir)).filter((name) => /^events-\d{4}-\d{2}-\d{2}\.jsonl$/.test(name)).sort()
    } catch (error) {
      this.noteWriteFailure(error, 'observability event log could not be listed')
      return
    }

    const loaded: ObservabilityEvent[] = []
    for (const file of files) {
      const stamp = file.slice('events-'.length, 'events-YYYY-MM-DD'.length)
      const fileDay = Date.parse(`${stamp}T00:00:00.000Z`)
      if (!Number.isFinite(fileDay)) continue
      if (fileDay < cutoff - DAY) {
        // Retention: remove whole old files once they are outside the configured window.
        await unlink(path.join(this.dir, file)).catch(() => undefined)
        continue
      }
      try {
        const text = await readFile(path.join(this.dir, file), 'utf8')
        for (const line of text.split('\n')) {
          if (!line.trim()) continue
          const event = parsePersisted(line)
          if (event && event.at >= cutoff) loaded.push(event)
        }
      } catch (error) {
        this.noteWriteFailure(error, `observability event log ${file} could not be read`)
      }
    }

    loaded.sort((a, b) => a.at - b.at)
    const bounded = loaded.length > this.maxEvents ? loaded.slice(loaded.length - this.maxEvents) : loaded
    for (const event of bounded) this.apply(event)
    this.prune(now)
    if (bounded.length > 0) this.log.info({ events: bounded.length, dir: this.dir }, 'observability event log loaded')
  }

  /** Records one real event. Synchronous in memory; the disk append is queued in the background. */
  record(event: ObservabilityEvent): void {
    if (!this.enabled) return
    this.apply(event)
    const now = this.now()
    this.prune(now)
    this.persist(event)
  }

  /** Waits for queued disk writes. Useful in tests and graceful shutdown. */
  async flush(): Promise<void> {
    await this.writeChain
  }

  private apply(event: ObservabilityEvent): void {
    const bucket = this.bucketFor(event.at)
    // API calls and page views identify a learner session. Static media requests are
    // traffic, but they carry no visitor id and would double-count the same device.
    if (event.kind === 'pageview' || event.path.startsWith('/api')) bucket.sessions.add(event.session)

    if (event.kind === 'pageview') {
      bucket.pageViews++
    } else {
      bucket.requests++
      const failed = event.status !== null && event.status >= 400
      if (failed) {
        bucket.failed++
        if ((event.status ?? 0) >= 500) bucket.serverErrors++
        else bucket.clientErrors++
      }
      if (event.durationMs !== null && validDuration(event.durationMs)) {
        bucket.durations.push(event.durationMs)
        const key = `${event.method} ${event.path}`
        let endpoint = bucket.endpoints.get(key)
        if (!endpoint) {
          endpoint = { method: event.method, path: event.path, requests: 0, failed: 0, durations: [] }
          bucket.endpoints.set(key, endpoint)
        }
        endpoint.requests++
        if (failed) endpoint.failed++
        endpoint.durations.push(event.durationMs)
      } else {
        // A request without a duration still counts; it just cannot contribute to latency.
        const key = `${event.method} ${event.path}`
        let endpoint = bucket.endpoints.get(key)
        if (!endpoint) {
          endpoint = { method: event.method, path: event.path, requests: 0, failed: 0, durations: [] }
          bucket.endpoints.set(key, endpoint)
        }
        endpoint.requests++
        if (failed) endpoint.failed++
      }
    }

    this.eventCount++
    this.recentAll.push(event)
    if (this.recentAll.length > RECENT_ACTIVITY) this.recentAll = this.recentAll.slice(-RECENT_ACTIVITY)
    if (event.kind === 'request' && event.status !== null && event.status >= 400) {
      this.recentErrors.push(event)
      if (this.recentErrors.length > RECENT_ERRORS) this.recentErrors = this.recentErrors.slice(-RECENT_ERRORS)
    }
  }

  private bucketFor(at: number): MinuteBucket {
    const start = alignMinute(at)
    let bucket = this.buckets.get(start)
    if (!bucket) {
      bucket = {
        start,
        requests: 0,
        failed: 0,
        clientErrors: 0,
        serverErrors: 0,
        pageViews: 0,
        durations: [],
        sessions: new Set(),
        endpoints: new Map(),
      }
      this.buckets.set(start, bucket)
    }
    return bucket
  }

  private prune(now: number): void {
    const cutoff = alignMinute(now - this.retentionDays * DAY)
    for (const [start, bucket] of this.buckets) {
      if (start < cutoff) {
        this.buckets.delete(start)
        this.eventCount -= bucket.requests + bucket.pageViews
      }
    }
    // Safety cap for old buckets. The current minute is never dropped: that would
    // erase live data during a burst instead of merely bounding memory.
    const currentStart = alignMinute(now)
    while (this.eventCount > this.maxEvents) {
      const oldest = this.oldestBucketStart()
      if (oldest === null || oldest >= currentStart) break
      const bucket = this.buckets.get(oldest)
      if (!bucket) break
      this.buckets.delete(oldest)
      this.eventCount -= bucket.requests + bucket.pageViews
    }
    if (this.eventCount < 0) this.eventCount = 0
  }

  private oldestBucketStart(): number | null {
    let oldest: number | null = null
    for (const start of this.buckets.keys()) if (oldest === null || start < oldest) oldest = start
    return oldest
  }

  private persist(event: ObservabilityEvent): void {
    const day = new Date(event.at).toISOString().slice(0, 10)
    const line = JSON.stringify({
      t: event.at,
      k: event.kind === 'request' ? 'r' : 'p',
      m: event.method,
      p: event.path,
      s: event.status,
      d: event.durationMs,
      v: event.session,
    } satisfies PersistedEvent)
    const file = path.join(this.dir, `events-${day}.jsonl`)
    this.writeChain = this.writeChain
      .then(async () => {
        await mkdir(this.dir, { recursive: true })
        await appendFile(file, `${line}\n`, 'utf8')
      })
      .catch((error: unknown) => {
        this.noteWriteFailure(error, 'observability event could not be written; metrics remain available in memory')
      })
  }

  private noteWriteFailure(error: unknown, message: string): void {
    this.writeFailures++
    if (this.writeErrorLogged) return
    this.writeErrorLogged = true
    this.log.warn({ err: error instanceof Error ? error.message : String(error) }, message)
  }

  /** Builds the dashboard payload strictly from retained events. */
  overview(windowMinutes: number, now = this.now()): ObservabilityOverview {
    this.prune(now)
    const window = Math.min(OBSERVABILITY_LIMITS.maxWindowMinutes, Math.max(OBSERVABILITY_LIMITS.minWindowMinutes, Math.round(windowMinutes)))
    const end = alignMinute(now)
    const first = end - (window - 1) * MINUTE

    const series: ObservabilityOverview['series'] = []
    const durations: number[] = []
    let requests = 0
    let failed = 0
    let clientErrors = 0
    let serverErrors = 0
    let pageViews = 0
    const endpoints = new Map<string, EndpointBucket>()

    for (let start = first; start <= end; start += MINUTE) {
      const bucket = this.buckets.get(start)
      if (!bucket) {
        series.push({ at: new Date(start).toISOString(), requests: 0, failed: 0, pageViews: 0, avgMs: null, p95Ms: null })
        continue
      }
      requests += bucket.requests
      failed += bucket.failed
      clientErrors += bucket.clientErrors
      serverErrors += bucket.serverErrors
      pageViews += bucket.pageViews
      durations.push(...bucket.durations)
      for (const [key, endpoint] of bucket.endpoints) {
        let merged = endpoints.get(key)
        if (!merged) {
          merged = { method: endpoint.method, path: endpoint.path, requests: 0, failed: 0, durations: [] }
          endpoints.set(key, merged)
        }
        merged.requests += endpoint.requests
        merged.failed += endpoint.failed
        merged.durations.push(...endpoint.durations)
      }
      series.push({
        at: new Date(start).toISOString(),
        requests: bucket.requests,
        failed: bucket.failed,
        pageViews: bucket.pageViews,
        avgMs: average(bucket.durations),
        p95Ms: percentile(bucket.durations, 0.95),
      })
    }

    const activeFirst = end - (OBSERVABILITY_LIMITS.activeWindowMinutes - 1) * MINUTE
    const sessions = new Set<string>()
    for (const [start, bucket] of this.buckets) {
      if (start < activeFirst || start > end) continue
      for (const session of bucket.sessions) sessions.add(session)
    }

    const since = this.oldestBucketStart()
    const inWindow = (at: number) => at >= first
    const recentErrors = this.recentErrors
      .filter((event) => inWindow(event.at))
      .sort((a, b) => b.at - a.at)
      .slice(0, 20)
      .map(toRecent)
    const recentActivity = this.recentAll
      .filter((event) => inWindow(event.at))
      .sort((a, b) => b.at - a.at)
      .slice(0, 25)
      .map(toRecent)

    const endpointList = [...endpoints.values()]
      .map((endpoint) => ({
        method: endpoint.method,
        path: endpoint.path,
        requests: endpoint.requests,
        failed: endpoint.failed,
        avgMs: average(endpoint.durations),
        p95Ms: percentile(endpoint.durations, 0.95),
      }))
      .sort((a, b) => b.requests - a.requests || a.path.localeCompare(b.path))
      .slice(0, 50)

    return {
      generatedAt: new Date(now).toISOString(),
      windowMinutes: window,
      requests: {
        total: requests,
        failed,
        clientErrors,
        serverErrors,
        errorRate: requests === 0 ? null : round(failed / requests, 4),
        perMinute: round(requests / window, 2),
      },
      pageViews: { total: pageViews, perMinute: round(pageViews / window, 2) },
      latency: {
        avgMs: average(durations),
        p50Ms: percentile(durations, 0.5),
        p95Ms: percentile(durations, 0.95),
        p99Ms: percentile(durations, 0.99),
        maxMs: durations.length === 0 ? null : round(Math.max(...durations)),
      },
      active: { windowMinutes: OBSERVABILITY_LIMITS.activeWindowMinutes, sessions: sessions.size },
      series,
      endpoints: endpointList,
      recentErrors,
      recentActivity,
      retention: {
        since: since === null ? null : new Date(since).toISOString(),
        events: this.eventCount,
        storage: 'jsonl',
        persistenceHealthy: this.writeFailures === 0,
      },
    }
  }
}

function parsePersisted(line: string): ObservabilityEvent | null {
  let raw: unknown
  try {
    raw = JSON.parse(line)
  } catch {
    return null
  }
  if (!raw || typeof raw !== 'object') return null
  const event = raw as Partial<PersistedEvent>
  if (typeof event.t !== 'number' || !Number.isFinite(event.t)) return null
  if (event.k !== 'r' && event.k !== 'p') return null
  if (typeof event.m !== 'string' || event.m.length === 0 || event.m.length > 10) return null
  if (typeof event.p !== 'string' || event.p.length === 0 || event.p.length > 200) return null
  if (event.s !== null && !validStatus(event.s)) return null
  if (event.d !== null && !validDuration(event.d)) return null
  if (typeof event.v !== 'string' || event.v.length === 0 || event.v.length > 64) return null
  return {
    at: event.t,
    kind: event.k === 'r' ? 'request' : 'pageview',
    method: event.m,
    path: event.p,
    status: event.s,
    durationMs: event.d,
    session: event.v,
  }
}

function toRecent(event: ObservabilityEvent): ObservabilityOverview['recentActivity'][number] {
  return {
    at: new Date(event.at).toISOString(),
    kind: event.kind,
    method: event.method,
    path: event.path,
    status: event.status,
    durationMs: event.durationMs === null ? null : round(event.durationMs),
  }
}

/** Builds the store from configuration and loads any retained event log. */
export async function createObservabilityStore(config: ServerConfig, log: Logger): Promise<ObservabilityStore> {
  const store = new ObservabilityStore({
    dir: config.observability.dir,
    log,
    retentionDays: config.observability.retentionDays,
    maxEvents: config.observability.maxEvents,
    enabled: config.observability.enabled,
  })
  await store.init()
  return store
}
