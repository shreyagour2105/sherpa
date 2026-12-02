import { z } from 'zod'

/**
 * Observability contract. The dashboard reads only aggregated, real request and
 * page-view events; it never receives request bodies, query strings or raw IPs.
 */
export const OBSERVABILITY_ROUTES = {
  overview: { method: 'GET', path: '/api/observability/overview' },
  pageView: { method: 'POST', path: '/api/observability/pageview' },
} as const

export const OBSERVABILITY_LIMITS = {
  /** Oldest window the dashboard may request. */
  minWindowMinutes: 1,
  /** Largest aggregation window, matching the server's in-memory retention. */
  maxWindowMinutes: 60,
  /** "Active" means a distinct browser/device seen inside this rolling window. */
  activeWindowMinutes: 5,
  /** Poll cadence used by the dashboard; also documented for operators. */
  refreshMs: 5_000,
} as const

export const ObservabilityEventKindSchema = z.enum(['request', 'pageview'])
export type ObservabilityEventKind = z.infer<typeof ObservabilityEventKindSchema>

/** Body sent by the learner app when the route changes. Deliberately tiny and path-only. */
export const PageViewRequestSchema = z
  .object({
    path: z.string().trim().min(1).max(200),
  })
  .strict()
export type PageViewRequest = z.infer<typeof PageViewRequestSchema>

export const ObservabilitySeriesPointSchema = z
  .object({
    /** Start of the one-minute bucket (UTC, ISO 8601). */
    at: z.iso.datetime(),
    requests: z.number().int().nonnegative(),
    failed: z.number().int().nonnegative(),
    pageViews: z.number().int().nonnegative(),
    /** Null when the bucket contains no request with a duration. */
    avgMs: z.number().nonnegative().nullable(),
    p95Ms: z.number().nonnegative().nullable(),
  })
  .strict()
export type ObservabilitySeriesPoint = z.infer<typeof ObservabilitySeriesPointSchema>

export const ObservabilityEndpointSchema = z
  .object({
    method: z.string().max(10),
    path: z.string().max(200),
    requests: z.number().int().nonnegative(),
    failed: z.number().int().nonnegative(),
    avgMs: z.number().nonnegative().nullable(),
    p95Ms: z.number().nonnegative().nullable(),
  })
  .strict()
export type ObservabilityEndpoint = z.infer<typeof ObservabilityEndpointSchema>

export const ObservabilityRecentEventSchema = z
  .object({
    at: z.iso.datetime(),
    kind: ObservabilityEventKindSchema,
    method: z.string().max(10),
    path: z.string().max(200),
    /** Null for page views. */
    status: z.number().int().min(0).max(599).nullable(),
    durationMs: z.number().nonnegative().nullable(),
  })
  .strict()
export type ObservabilityRecentEvent = z.infer<typeof ObservabilityRecentEventSchema>

export const ObservabilityOverviewSchema = z
  .object({
    generatedAt: z.iso.datetime(),
    windowMinutes: z.number().int().min(OBSERVABILITY_LIMITS.minWindowMinutes).max(OBSERVABILITY_LIMITS.maxWindowMinutes),
    requests: z
      .object({
        total: z.number().int().nonnegative(),
        failed: z.number().int().nonnegative(),
        clientErrors: z.number().int().nonnegative(),
        serverErrors: z.number().int().nonnegative(),
        /** failed / total, or null when there were no requests. */
        errorRate: z.number().min(0).max(1).nullable(),
        perMinute: z.number().nonnegative(),
      })
      .strict(),
    pageViews: z
      .object({
        total: z.number().int().nonnegative(),
        perMinute: z.number().nonnegative(),
      })
      .strict(),
    latency: z
      .object({
        avgMs: z.number().nonnegative().nullable(),
        p50Ms: z.number().nonnegative().nullable(),
        p95Ms: z.number().nonnegative().nullable(),
        p99Ms: z.number().nonnegative().nullable(),
        maxMs: z.number().nonnegative().nullable(),
      })
      .strict(),
    active: z
      .object({
        windowMinutes: z.number().int().positive(),
        /** Distinct browsers/devices observed inside the active window. */
        sessions: z.number().int().nonnegative(),
      })
      .strict(),
    series: z.array(ObservabilitySeriesPointSchema).max(OBSERVABILITY_LIMITS.maxWindowMinutes + 1),
    endpoints: z.array(ObservabilityEndpointSchema).max(50),
    recentErrors: z.array(ObservabilityRecentEventSchema).max(20),
    recentActivity: z.array(ObservabilityRecentEventSchema).max(25),
    retention: z
      .object({
        /** Oldest retained bucket, or null before any traffic. */
        since: z.iso.datetime().nullable(),
        events: z.number().int().nonnegative(),
        storage: z.literal('jsonl'),
        /** False when the append-only event log could not be written. */
        persistenceHealthy: z.boolean(),
      })
      .strict(),
  })
  .strict()
export type ObservabilityOverview = z.infer<typeof ObservabilityOverviewSchema>
