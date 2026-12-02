import { OBSERVABILITY_LIMITS, type ObservabilityOverview, type ObservabilityRecentEvent, type ObservabilitySeriesPoint } from '@sherpa/shared'
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  Clock,
  Eye,
  Gauge,
  LogOut,
  RefreshCw,
  Server,
  ShieldCheck,
  Timer,
  Users,
} from 'lucide-react'
import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react'
import { SiteFooter, SiteHeader } from '../components/SiteHeader'
import { ApiClientError, getObservabilityOverview } from '../services/api'

const TOKEN_KEY = 'sherpa.observability.token'
const WINDOWS = [5, 15, 30, 60] as const

const number = new Intl.NumberFormat()
const integer = (n: number) => number.format(Math.round(n))

function readToken(): string {
  try {
    return window.sessionStorage.getItem(TOKEN_KEY) ?? ''
  } catch {
    return ''
  }
}

function saveToken(token: string): void {
  try {
    window.sessionStorage.setItem(TOKEN_KEY, token)
  } catch {
    // The token still works for this page view; only persistence is unavailable.
  }
}

function clearToken(): void {
  try {
    window.sessionStorage.removeItem(TOKEN_KEY)
  } catch {
    // ignore
  }
}

function formatMs(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  if (value >= 1_000) return `${(value / 1_000).toFixed(2)} s`
  if (value >= 100) return `${Math.round(value)} ms`
  return `${value.toFixed(1)} ms`
}

function formatPercent(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  const percent = value * 100
  return `${percent >= 10 ? percent.toFixed(1) : percent.toFixed(2)}%`
}

function formatRate(value: number): string {
  if (value === 0) return '0'
  return value >= 100 ? integer(value) : value.toFixed(1)
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

function formatRelative(iso: string): string {
  const seconds = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1_000))
  if (seconds < 10) return 'just now'
  if (seconds < 60) return `${seconds}s ago`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  return `${Math.floor(minutes / 60)}h ago`
}

function errorText(error: unknown): string {
  if (error instanceof ApiClientError) return error.message
  if (error instanceof Error) return error.message
  return 'The dashboard could not reach the server.'
}

function errorCode(error: unknown): string | null {
  return error instanceof ApiClientError ? error.code : null
}

/* ------------------------------------------------------------------ charts */

const CHART = { width: 760, height: 230, padX: 40, padY: 22 }
const PLOT_W = CHART.width - CHART.padX * 2
const PLOT_H = CHART.height - CHART.padY * 2

function valueMax(series: ObservabilitySeriesPoint[]): number {
  return Math.max(
    1,
    ...series.map((point) => Math.max(point.requests, point.pageViews, point.failed)),
  )
}

function polylineSegments(
  values: (number | null)[],
  x: (index: number) => number,
  y: (value: number) => number,
): string[] {
  const segments: string[] = []
  let current: string[] = []
  values.forEach((value, index) => {
    if (value === null || !Number.isFinite(value)) {
      if (current.length > 1) segments.push(current.join(' '))
      current = []
      return
    }
    current.push(`${x(index).toFixed(1)},${y(value).toFixed(1)}`)
  })
  if (current.length > 1) segments.push(current.join(' '))
  return segments
}

function ChartFrame({
  title,
  description,
  children,
  empty,
}: {
  title: string
  description: string
  children: ReactNode
  empty: boolean
}) {
  return (
    <figure className="rounded-xl border border-[#252923]/10 bg-white/80 p-5 shadow-sm">
      <figcaption>
        <h2 className="font-serif text-xl tracking-tight">{title}</h2>
        <p className="mt-0.5 text-xs text-[#252923]/60">{description}</p>
      </figcaption>
      {empty ? (
        <div className="mt-6 flex h-40 items-center justify-center rounded-lg border border-dashed border-[#252923]/15 bg-[#F4F2EC]/60 text-sm text-[#252923]/55">
          No traffic in this window yet. Open a page or use the app to see live data.
        </div>
      ) : (
        <div className="mt-4">{children}</div>
      )}
    </figure>
  )
}

function TrafficChart({ series }: { series: ObservabilitySeriesPoint[] }) {
  const max = valueMax(series)
  const n = series.length
  const band = PLOT_W / Math.max(1, n)
  const barWidth = Math.max(2, band * 0.48)
  const xAt = (index: number) => CHART.padX + band * (index + 0.5)
  const yAt = (value: number) => CHART.padY + PLOT_H - (value / max) * PLOT_H
  const pagePoints = polylineSegments(
    series.map((point) => point.pageViews),
    xAt,
    yAt,
  )
  const totalRequests = series.reduce((sum, point) => sum + point.requests, 0)
  const totalFailed = series.reduce((sum, point) => sum + point.failed, 0)

  return (
    <ChartFrame
      title="Traffic per minute"
      description="Real HTTP requests and learner page views. Failed requests are overlaid in terracotta."
      empty={totalRequests + totalFailed === 0 && series.every((point) => point.pageViews === 0)}
    >
      <svg
        viewBox={`0 0 ${CHART.width} ${CHART.height}`}
        className="h-auto w-full"
        role="img"
        aria-label={`Traffic chart: ${totalRequests} requests and ${series.reduce((sum, point) => sum + point.pageViews, 0)} page views in this window, with ${totalFailed} failed requests.`}
      >
        <title>Traffic per minute</title>
        <desc>Forest bars are requests, terracotta bars are failed requests, and the sage line is page views.</desc>
        {[0, 1, 2, 3].map((line) => {
          const y = CHART.padY + (PLOT_H / 3) * line
          const value = Math.round((max / 3) * (3 - line))
          return (
            <g key={line}>
              <line x1={CHART.padX} x2={CHART.width - CHART.padX} y1={y} y2={y} stroke="#252923" strokeOpacity="0.08" />
              <text x={CHART.padX - 8} y={y + 3} textAnchor="end" fontSize="9" fill="#252923" fillOpacity="0.45">
                {integer(value)}
              </text>
            </g>
          )
        })}
        {series.map((point, index) => {
          const cx = xAt(index)
          const requestHeight = (point.requests / max) * PLOT_H
          const failedHeight = (point.failed / max) * PLOT_H
          return (
            <g key={point.at}>
              <title>{`${formatTime(point.at)} · ${point.requests} requests, ${point.failed} failed, ${point.pageViews} page views`}</title>
              <rect
                x={cx - barWidth / 2}
                y={CHART.padY + PLOT_H - requestHeight}
                width={barWidth}
                height={Math.max(point.requests > 0 ? 2 : 0, requestHeight)}
                rx={2}
                fill="#56764B"
                fillOpacity="0.82"
              />
              {point.failed > 0 && (
                <rect
                  x={cx - barWidth / 2}
                  y={CHART.padY + PLOT_H - failedHeight}
                  width={barWidth}
                  height={Math.max(2, failedHeight)}
                  rx={2}
                  fill="#B4553F"
                />
              )}
            </g>
          )
        })}
        {pagePoints.map((points, index) => (
          <polyline key={index} points={points} fill="none" stroke="#8FAF82" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        ))}
        {series.map((point, index) =>
          point.pageViews > 0 ? <circle key={`${point.at}-pv`} cx={xAt(index)} cy={yAt(point.pageViews)} r="2.2" fill="#8FAF82" /> : null,
        )}
        <line x1={CHART.padX} x2={CHART.width - CHART.padX} y1={CHART.padY + PLOT_H} y2={CHART.padY + PLOT_H} stroke="#252923" strokeOpacity="0.18" />
        {[0, Math.floor((n - 1) / 2), n - 1]
          .filter((index, position, all) => index >= 0 && all.indexOf(index) === position)
          .map((index) => (
            <text
              key={index}
              x={xAt(index)}
              y={CHART.height - 4}
              textAnchor={index === 0 ? 'start' : index === n - 1 ? 'end' : 'middle'}
              fontSize="9"
              fill="#252923"
              fillOpacity="0.5"
            >
              {formatTime(series[index]?.at ?? new Date().toISOString())}
            </text>
          ))}
      </svg>
      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-[#252923]/65" aria-label="Chart legend">
        <li className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#56764B]" aria-hidden /> Requests
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#B4553F]" aria-hidden /> Failed
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-0.5 w-3 bg-[#8FAF82]" aria-hidden /> Page views
        </li>
      </ul>
    </ChartFrame>
  )
}

function LatencyChart({ series }: { series: ObservabilitySeriesPoint[] }) {
  const max = Math.max(1, ...series.map((point) => point.p95Ms ?? 0))
  const n = series.length
  const xAt = (index: number) => CHART.padX + (n <= 1 ? PLOT_W / 2 : (index / (n - 1)) * PLOT_W)
  const yAt = (value: number) => CHART.padY + PLOT_H - (value / max) * PLOT_H
  const avgSegments = polylineSegments(
    series.map((point) => point.avgMs),
    xAt,
    yAt,
  )
  const p95Segments = polylineSegments(
    series.map((point) => point.p95Ms),
    xAt,
    yAt,
  )
  const samples = series.filter((point) => point.avgMs !== null).length

  return (
    <ChartFrame
      title="Response latency"
      description="Average and P95 server response time per minute, measured around every real request."
      empty={samples === 0}
    >
      <svg
        viewBox={`0 0 ${CHART.width} ${CHART.height}`}
        className="h-auto w-full"
        role="img"
        aria-label={`Latency chart with ${samples} measured minutes.`}
      >
        <title>Response latency per minute</title>
        <desc>Solid forest line is the average; dashed terracotta line is the 95th percentile.</desc>
        {[0, 1, 2, 3].map((line) => {
          const y = CHART.padY + (PLOT_H / 3) * line
          const value = (max / 3) * (3 - line)
          return (
            <g key={line}>
              <line x1={CHART.padX} x2={CHART.width - CHART.padX} y1={y} y2={y} stroke="#252923" strokeOpacity="0.08" />
              <text x={CHART.padX - 8} y={y + 3} textAnchor="end" fontSize="9" fill="#252923" fillOpacity="0.45">
                {value >= 1_000 ? `${(value / 1_000).toFixed(1)}s` : `${Math.round(value)}ms`}
              </text>
            </g>
          )
        })}
        {avgSegments.map((points, index) => (
          <polyline key={`avg-${index}`} points={points} fill="none" stroke="#56764B" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
        ))}
        {p95Segments.map((points, index) => (
          <polyline
            key={`p95-${index}`}
            points={points}
            fill="none"
            stroke="#B4553F"
            strokeWidth="1.8"
            strokeDasharray="5 4"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ))}
        {series.map((point, index) =>
          point.p95Ms !== null ? (
            <circle key={`${point.at}-p95`} cx={xAt(index)} cy={yAt(point.p95Ms)} r="2.1" fill="#B4553F">
              <title>{`${formatTime(point.at)} · P95 ${formatMs(point.p95Ms)}, average ${formatMs(point.avgMs)}`}</title>
            </circle>
          ) : null,
        )}
        <line x1={CHART.padX} x2={CHART.width - CHART.padX} y1={CHART.padY + PLOT_H} y2={CHART.padY + PLOT_H} stroke="#252923" strokeOpacity="0.18" />
        {[0, Math.floor((n - 1) / 2), n - 1]
          .filter((index, position, all) => index >= 0 && all.indexOf(index) === position)
          .map((index) => (
            <text
              key={index}
              x={xAt(index)}
              y={CHART.height - 4}
              textAnchor={index === 0 ? 'start' : index === n - 1 ? 'end' : 'middle'}
              fontSize="9"
              fill="#252923"
              fillOpacity="0.5"
            >
              {formatTime(series[index]?.at ?? new Date().toISOString())}
            </text>
          ))}
      </svg>
      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-[#252923]/65" aria-label="Chart legend">
        <li className="flex items-center gap-1.5">
          <span className="h-0.5 w-3 bg-[#56764B]" aria-hidden /> Average
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-0.5 w-3 border-t border-dashed border-[#B4553F]" aria-hidden /> P95
        </li>
      </ul>
    </ChartFrame>
  )
}

/* ------------------------------------------------------------------ pieces */

function MetricCard({
  label,
  value,
  detail,
  icon,
  tone = 'sage',
}: {
  label: string
  value: string
  detail: string
  icon: ReactNode
  tone?: 'sage' | 'terracotta' | 'neutral'
}) {
  const iconTone =
    tone === 'terracotta' ? 'bg-[#B4553F]/10 text-[#9B4330]' : tone === 'neutral' ? 'bg-[#252923]/8 text-[#252923]/70' : 'bg-[#56764B]/12 text-[#3f5a37]'
  return (
    <article className="rounded-xl border border-[#252923]/10 bg-white/80 p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#252923]/55">{label}</p>
        <span className={`flex h-9 w-9 items-center justify-center rounded-full ${iconTone}`} aria-hidden>
          {icon}
        </span>
      </div>
      <p className="mt-3 font-serif text-3xl leading-none tracking-tight text-[#252923]">{value}</p>
      <p className="mt-2 text-xs leading-relaxed text-[#252923]/60">{detail}</p>
    </article>
  )
}

function StatusBadge({ status }: { status: number | null }) {
  if (status === null) return <span className="text-xs text-[#252923]/45">—</span>
  const tone = status >= 500 ? 'bg-[#B4553F]/12 text-[#8f3b2a]' : status >= 400 ? 'bg-[#C58A2E]/15 text-[#7a5517]' : 'bg-[#56764B]/12 text-[#3f5a37]'
  return <span className={`inline-flex rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold ${tone}`}>{status}</span>
}

function ActivityRow({ event }: { event: ObservabilityRecentEvent }) {
  return (
    <li className="flex items-center gap-3 px-1 py-2.5">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#252923]/5 text-[#252923]/60" aria-hidden>
        {event.kind === 'pageview' ? <Eye size={14} /> : <Server size={14} />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm text-[#252923]" title={event.path}>
          {event.kind === 'pageview' ? 'Page view' : event.method} <span className="font-mono text-[12px] text-[#252923]/65">{event.path}</span>
        </p>
        <p className="text-[11px] text-[#252923]/45">
          {formatTime(event.at)} · {formatRelative(event.at)}
          {event.durationMs !== null ? ` · ${formatMs(event.durationMs)}` : ''}
        </p>
      </div>
      <StatusBadge status={event.status} />
    </li>
  )
}

function DashboardSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading observability metrics" className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {Array.from({ length: 5 }, (_, index) => (
          <div key={index} className="h-36 animate-pulse rounded-xl border border-[#252923]/10 bg-white/60" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="h-80 animate-pulse rounded-xl border border-[#252923]/10 bg-white/60" />
        <div className="h-80 animate-pulse rounded-xl border border-[#252923]/10 bg-white/60" />
      </div>
    </div>
  )
}

function TokenGate({
  draft,
  setDraft,
  onSubmit,
  error,
}: {
  draft: string
  setDraft: (value: string) => void
  onSubmit: (event: FormEvent) => void
  error: string | null
}) {
  const inputId = useId()
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-6 py-16">
      <div className="rounded-2xl border border-[#252923]/10 bg-white/85 p-7 shadow-sm">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#56764B]/12 text-[#3f5a37]" aria-hidden>
          <ShieldCheck size={24} />
        </span>
        <h1 className="mt-4 font-serif text-3xl tracking-tight">Observability access</h1>
        <p className="mt-2 text-sm leading-relaxed text-[#252923]/70">
          This dashboard shows live, aggregated server telemetry. Enter the access token configured on the server in{' '}
          <code className="rounded bg-[#252923]/6 px-1 py-0.5 font-mono text-[12px]">OBSERVABILITY_ADMIN_TOKEN</code>.
        </p>
        <form onSubmit={onSubmit} className="mt-6 space-y-3">
          <label htmlFor={inputId} className="block text-sm font-medium">
            Access token
          </label>
          <input
            id={inputId}
            type="password"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            autoComplete="off"
            autoFocus
            placeholder="Paste the dashboard token"
            aria-describedby={error ? `${inputId}-error` : `${inputId}-hint`}
            className="w-full rounded-md border border-[#252923]/20 bg-white px-3 py-2.5 text-sm outline-none focus-visible:border-[#56764B] focus-visible:ring-2 focus-visible:ring-[#56764B]/30"
          />
          <p id={`${inputId}-hint`} className="text-xs text-[#252923]/50">
            Kept in this tab's session storage only. It is never included in the frontend bundle.
          </p>
          {error && (
            <p id={`${inputId}-error`} role="alert" className="rounded-md border border-[#B4553F]/25 bg-[#B4553F]/8 px-3 py-2 text-sm text-[#8f3b2a]">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={draft.trim().length < 8}
            className="w-full rounded-md bg-[#252923] px-4 py-2.5 font-medium text-[#F4F2EC] hover:bg-[#3a3f37] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#56764B] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Open dashboard
          </button>
        </form>
      </div>
      <p className="mt-4 text-center text-xs leading-relaxed text-[#252923]/50">
        Request bodies, query strings, raw IP addresses and learner answers are never recorded.
      </p>
    </main>
  )
}

function Unavailable({ message, code, onRetry, onSignOut }: { message: string; code: string | null; onRetry: () => void; onSignOut: () => void }) {
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-16">
      <div className="rounded-2xl border border-[#B4553F]/20 bg-white/85 p-7 shadow-sm">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#B4553F]/10 text-[#8f3b2a]" aria-hidden>
          <AlertCircle size={24} />
        </span>
        <h1 className="mt-4 font-serif text-3xl tracking-tight">Dashboard unavailable</h1>
        <p role="alert" className="mt-2 text-sm leading-relaxed text-[#252923]/70">
          {message}
        </p>
        {code === 'OBSERVABILITY_DISABLED' && (
          <p className="mt-3 rounded-md border border-[#252923]/10 bg-[#F4F2EC] p-3 text-xs leading-relaxed text-[#252923]/65">
            Traffic is still being recorded. Ask the server operator to set a 16+ character{' '}
            <code className="font-mono">OBSERVABILITY_ADMIN_TOKEN</code> and restart the backend, then sign in again.
          </p>
        )}
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onRetry}
            className="rounded-md bg-[#252923] px-4 py-2.5 text-sm font-medium text-[#F4F2EC] hover:bg-[#3a3f37] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#56764B]"
          >
            Try again
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="rounded-md border border-[#252923]/20 px-4 py-2.5 text-sm font-medium hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#56764B]"
          >
            Use a different token
          </button>
        </div>
      </div>
    </main>
  )
}

/* ------------------------------------------------------------------ page */

export function ObservabilityPage() {
  const [token, setToken] = useState(readToken)
  const [draft, setDraft] = useState('')
  const [overview, setOverview] = useState<ObservabilityOverview | null>(null)
  const [windowMinutes, setWindowMinutes] = useState<number>(15)
  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [errorCodeValue, setErrorCodeValue] = useState<string | null>(null)
  const [authError, setAuthError] = useState<string | null>(null)
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    if (!token) return
    const controller = new AbortController()
    let active = true

    const load = async (initial: boolean) => {
      if (!active) return
      if (initial) setLoading(true)
      else setRefreshing(true)
      try {
        const data = await getObservabilityOverview(windowMinutes, token, controller.signal)
        if (!active) return
        setOverview(data)
        setLastUpdated(new Date())
        setError(null)
        setErrorCodeValue(null)
        setAuthError(null)
      } catch (err) {
        if (!active) return
        if (err instanceof ApiClientError && err.code === 'CANCELLED') return
        if (err instanceof ApiClientError && err.code === 'UNAUTHORIZED') {
          clearToken()
          setToken('')
          setAuthError(err.message)
          setOverview(null)
          return
        }
        setError(errorText(err))
        setErrorCodeValue(errorCode(err))
      } finally {
        if (active) {
          setLoading(false)
          setRefreshing(false)
        }
      }
    }

    void load(true)
    const timer = window.setInterval(() => {
      if (!document.hidden) void load(false)
    }, OBSERVABILITY_LIMITS.refreshMs)
    const onVisibility = () => {
      if (!document.hidden) void load(false)
    }
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      active = false
      controller.abort()
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [token, windowMinutes, reloadKey])

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const next = draft.trim()
    if (next.length < 8) {
      setAuthError('Enter the full access token.')
      return
    }
    setAuthError(null)
    setError(null)
    setErrorCodeValue(null)
    setDraft('')
    setLoading(true)
    saveToken(next)
    setToken(next)
  }

  const signOut = () => {
    clearToken()
    setToken('')
    setDraft('')
    setOverview(null)
    setError(null)
    setErrorCodeValue(null)
    setAuthError(null)
    setLastUpdated(null)
  }

  const retry = () => {
    setError(null)
    setErrorCodeValue(null)
    setReloadKey((key) => key + 1)
  }

  const showGate = !token
  const showSkeleton = Boolean(token) && loading && !overview
  const showUnavailable = Boolean(token) && !overview && !loading && Boolean(error)

  return (
    <div className="flex min-h-screen flex-col bg-[#F4F2EC] text-[#252923]">
      <SiteHeader />
      {showGate ? (
        <TokenGate draft={draft} setDraft={setDraft} onSubmit={submit} error={authError} />
      ) : showUnavailable ? (
        <Unavailable message={error ?? 'The dashboard could not load.'} code={errorCodeValue} onRetry={retry} onSignOut={signOut} />
      ) : (
        <main className="mx-auto w-full max-w-7xl flex-1 px-6 pb-16 pt-4">
          <header className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#56764B]">Operations</p>
              <h1 className="mt-1 font-serif text-4xl tracking-tight sm:text-5xl">Application observability</h1>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#252923]/65">
                Live traffic, failure and latency data recorded by the Sherpa API across the whole application. Monitoring requests are
                excluded from every figure.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium ${
                  error ? 'border-[#C58A2E]/30 bg-[#C58A2E]/10 text-[#7a5517]' : 'border-[#56764B]/25 bg-[#56764B]/10 text-[#3f5a37]'
                }`}
                role="status"
              >
                <span className={`h-1.5 w-1.5 rounded-full ${error ? 'bg-[#C58A2E]' : 'animate-pulse bg-[#56764B]'}`} aria-hidden />
                {error ? 'Reconnecting' : 'Live'}
              </span>
              <button
                type="button"
                onClick={retry}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#252923]/15 bg-white/70 px-3 py-1.5 text-xs font-medium hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#56764B]"
                aria-label="Refresh dashboard now"
              >
                <RefreshCw size={13} className={refreshing || loading ? 'animate-spin' : ''} aria-hidden /> Refresh
              </button>
              <button
                type="button"
                onClick={signOut}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#252923]/15 bg-white/70 px-3 py-1.5 text-xs font-medium hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#56764B]"
              >
                <LogOut size={13} aria-hidden /> Sign out
              </button>
            </div>
          </header>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-b border-[#252923]/10 pb-4">
            <div className="flex items-center gap-1 rounded-lg border border-[#252923]/10 bg-white/60 p-1" role="group" aria-label="Aggregation window">
              {WINDOWS.map((minutes) => (
                <button
                  key={minutes}
                  type="button"
                  aria-pressed={windowMinutes === minutes}
                  onClick={() => setWindowMinutes(minutes)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#56764B] ${
                    windowMinutes === minutes ? 'bg-[#252923] text-[#F4F2EC]' : 'text-[#252923]/65 hover:bg-white'
                  }`}
                >
                  {minutes} min
                </button>
              ))}
            </div>
            <p className="text-xs text-[#252923]/55" aria-live="off">
              {lastUpdated ? `Updated ${lastUpdated.toLocaleTimeString()} · refreshes every ${OBSERVABILITY_LIMITS.refreshMs / 1_000}s` : 'Waiting for the first sample…'}
            </p>
          </div>

          {error && overview && (
            <div role="alert" className="mt-4 flex flex-wrap items-center gap-2 rounded-lg border border-[#C58A2E]/30 bg-[#C58A2E]/10 px-4 py-2.5 text-sm text-[#7a5517]">
              <AlertTriangle size={16} aria-hidden />
              <span>Live refresh failed: {error} Showing the last successful sample and retrying automatically.</span>
            </div>
          )}

          {showSkeleton ? (
            <div className="mt-6">
              <DashboardSkeleton />
            </div>
          ) : overview ? (
            <>
              <section aria-label="Key metrics" className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
                <MetricCard
                  label="Requests / min"
                  value={formatRate(overview.requests.perMinute)}
                  detail={`${integer(overview.requests.total)} real HTTP requests in the last ${overview.windowMinutes} min`}
                  icon={<Activity size={18} />}
                />
                <MetricCard
                  label="Error rate"
                  value={formatPercent(overview.requests.errorRate)}
                  detail={`${overview.requests.failed === 0 ? 'No failed requests' : `${integer(overview.requests.failed)} failed requests`}${overview.requests.serverErrors ? ` · ${integer(overview.requests.serverErrors)} server error${overview.requests.serverErrors === 1 ? '' : 's'}` : ''}`}
                  icon={<AlertTriangle size={18} />}
                  tone={overview.requests.failed > 0 ? 'terracotta' : 'sage'}
                />
                <MetricCard
                  label="Average latency"
                  value={formatMs(overview.latency.avgMs)}
                  detail={`P50 ${formatMs(overview.latency.p50Ms)} · max ${formatMs(overview.latency.maxMs)}`}
                  icon={<Timer size={18} />}
                />
                <MetricCard
                  label="P95 latency"
                  value={formatMs(overview.latency.p95Ms)}
                  detail={`P99 ${formatMs(overview.latency.p99Ms)} · measured from real responses`}
                  icon={<Gauge size={18} />}
                />
                <MetricCard
                  label="Active sessions"
                  value={integer(overview.active.sessions)}
                  detail={`Distinct devices seen in the last ${overview.active.windowMinutes} min`}
                  icon={<Users size={18} />}
                  tone="neutral"
                />
              </section>

              <section className="mt-4 grid gap-4 lg:grid-cols-2" aria-label="Live charts">
                <TrafficChart series={overview.series} />
                <LatencyChart series={overview.series} />
              </section>

              <section className="mt-4 grid gap-4 lg:grid-cols-[1.1fr_0.9fr]" aria-label="Failures and recent activity">
                <div className="rounded-xl border border-[#252923]/10 bg-white/80 p-5 shadow-sm">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h2 className="font-serif text-xl tracking-tight">Error log</h2>
                      <p className="mt-0.5 text-xs text-[#252923]/60">HTTP 4xx and 5xx responses in this window, newest first.</p>
                    </div>
                    <span className="rounded-full bg-[#252923]/5 px-2.5 py-1 text-[11px] font-medium text-[#252923]/60">{overview.recentErrors.length}</span>
                  </div>
                  {overview.recentErrors.length === 0 ? (
                    <div className="mt-5 rounded-lg border border-dashed border-[#56764B]/25 bg-[#56764B]/5 p-6 text-center text-sm text-[#3f5a37]">
                      No failed requests recorded in the last {overview.windowMinutes} minutes.
                    </div>
                  ) : (
                    <div className="mt-4 overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <caption className="sr-only">Recent failed requests</caption>
                        <thead>
                          <tr className="border-b border-[#252923]/10 text-[11px] uppercase tracking-wide text-[#252923]/45">
                            <th scope="col" className="py-2 pr-3 font-medium">Status</th>
                            <th scope="col" className="py-2 pr-3 font-medium">Time</th>
                            <th scope="col" className="py-2 pr-3 font-medium">Endpoint</th>
                            <th scope="col" className="py-2 text-right font-medium">Duration</th>
                          </tr>
                        </thead>
                        <tbody>
                          {overview.recentErrors.map((event, index) => (
                            <tr key={`${event.at}-${event.path}-${index}`} className="border-b border-[#252923]/5 last:border-0">
                              <td className="py-2.5 pr-3">
                                <StatusBadge status={event.status} />
                              </td>
                              <td className="whitespace-nowrap py-2.5 pr-3 text-xs text-[#252923]/55">{formatTime(event.at)}</td>
                              <td className="max-w-[16rem] truncate py-2.5 pr-3 font-mono text-[12px]" title={`${event.method} ${event.path}`}>
                                {event.method} {event.path}
                              </td>
                              <td className="whitespace-nowrap py-2.5 text-right text-xs text-[#252923]/55">{formatMs(event.durationMs)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-[#252923]/10 bg-white/80 p-5 shadow-sm">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h2 className="font-serif text-xl tracking-tight">Recent activity</h2>
                      <p className="mt-0.5 text-xs text-[#252923]/60">Requests and page views across the whole app.</p>
                    </div>
                    <Clock size={18} className="text-[#252923]/35" aria-hidden />
                  </div>
                  {overview.recentActivity.length === 0 ? (
                    <p className="mt-5 rounded-lg border border-dashed border-[#252923]/15 p-6 text-center text-sm text-[#252923]/55">
                      No activity yet. Use the learner app and this panel will update within seconds.
                    </p>
                  ) : (
                    <ul className="mt-3 max-h-[19rem] divide-y divide-[#252923]/5 overflow-y-auto pr-1">
                      {overview.recentActivity.map((event, index) => (
                        <ActivityRow key={`${event.at}-${event.kind}-${event.path}-${index}`} event={event} />
                      ))}
                    </ul>
                  )}
                </div>
              </section>

              <section className="mt-4 rounded-xl border border-[#252923]/10 bg-white/80 p-5 shadow-sm" aria-label="Endpoints">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h2 className="font-serif text-xl tracking-tight">Endpoints</h2>
                    <p className="mt-0.5 text-xs text-[#252923]/60">Real request volume and latency by route. High-cardinality IDs are folded.</p>
                  </div>
                  <p className="text-xs text-[#252923]/50">{overview.endpoints.length} observed routes</p>
                </div>
                {overview.endpoints.length === 0 ? (
                  <p className="mt-5 rounded-lg border border-dashed border-[#252923]/15 p-6 text-center text-sm text-[#252923]/55">
                    No endpoint traffic in this window.
                  </p>
                ) : (
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full min-w-[36rem] text-left text-sm">
                      <caption className="sr-only">Request volume and latency by endpoint</caption>
                      <thead>
                        <tr className="border-b border-[#252923]/10 text-[11px] uppercase tracking-wide text-[#252923]/45">
                          <th scope="col" className="py-2 pr-3 font-medium">Endpoint</th>
                          <th scope="col" className="py-2 pr-3 text-right font-medium">Requests</th>
                          <th scope="col" className="py-2 pr-3 text-right font-medium">Errors</th>
                          <th scope="col" className="py-2 pr-3 text-right font-medium">Avg</th>
                          <th scope="col" className="py-2 text-right font-medium">P95</th>
                        </tr>
                      </thead>
                      <tbody>
                        {overview.endpoints.slice(0, 15).map((endpoint) => (
                          <tr key={`${endpoint.method}-${endpoint.path}`} className="border-b border-[#252923]/5 last:border-0">
                            <td className="max-w-[26rem] truncate py-2.5 pr-3 font-mono text-[12px]" title={`${endpoint.method} ${endpoint.path}`}>
                              <span className="mr-2 inline-block rounded bg-[#252923]/5 px-1.5 py-0.5 text-[10px] font-semibold text-[#252923]/55">{endpoint.method}</span>
                              {endpoint.path}
                            </td>
                            <td className="py-2.5 pr-3 text-right tabular-nums">{integer(endpoint.requests)}</td>
                            <td className={`py-2.5 pr-3 text-right tabular-nums ${endpoint.failed > 0 ? 'text-[#8f3b2a]' : 'text-[#252923]/45'}`}>
                              {endpoint.failed}
                              <span className="ml-1 text-[10px] opacity-70">({formatPercent(endpoint.requests ? endpoint.failed / endpoint.requests : null)})</span>
                            </td>
                            <td className="py-2.5 pr-3 text-right tabular-nums text-[#252923]/65">{formatMs(endpoint.avgMs)}</td>
                            <td className="py-2.5 text-right tabular-nums text-[#252923]/65">{formatMs(endpoint.p95Ms)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <footer className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#252923]/10 bg-white/50 px-5 py-4 text-xs leading-relaxed text-[#252923]/55">
                <p className="max-w-3xl">
                  <span className="font-medium text-[#252923]/75">Genuine data only.</span> Figures are derived from {integer(overview.retention.events)} recorded event
                  {overview.retention.events === 1 ? '' : 's'} in the append-only JSONL log. Dashboard polling and page-view ingestion are excluded. No request bodies,
                  query strings, raw IP addresses or learner answers are stored.
                </p>
                <p className={`inline-flex items-center gap-1.5 ${overview.retention.persistenceHealthy ? 'text-[#3f5a37]' : 'text-[#8f3b2a]'}`}>
                  <ShieldCheck size={14} aria-hidden />
                  {overview.retention.persistenceHealthy ? 'Persistence healthy' : 'Persistence degraded — metrics in memory'}
                  {overview.retention.since ? ` · since ${new Date(overview.retention.since).toLocaleString()}` : ''}
                </p>
              </footer>
            </>
          ) : null}
        </main>
      )}
      <SiteFooter />
    </div>
  )
}
