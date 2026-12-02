import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js'

const buildTimeUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim()
const buildTimeAnonKey = (
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ??
  (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined)
)?.trim()

function cleanValue(v: string | undefined): string | undefined {
  const trimmed = v?.trim()
  if (!trimmed || trimmed.startsWith('<')) return undefined
  const first = trimmed[0]
  if ((first === '"' || first === "'") && trimmed.at(-1) === first) return trimmed.slice(1, -1).trim() || undefined
  return trimmed
}

export function validateSupabaseBrowserConfig(urlValue: string | undefined, keyValue: string | undefined): {
  valid: boolean
  url?: string
  key?: string
  reason?: 'missing' | 'invalid_url' | 'invalid_public_key' | 'project_mismatch'
} {
  const url = cleanValue(urlValue)
  const key = cleanValue(keyValue)
  if (!url || !key) return { valid: false, reason: 'missing' }
  let projectRef: string | undefined
  try {
    const parsed = new URL(url)
    const match = /^([a-z0-9]+)\.supabase\.co$/i.exec(parsed.hostname)
    if (parsed.protocol === 'https:' && match?.[1]) {
      projectRef = match[1].toLowerCase()
    } else if (!(parsed.protocol === 'http:' && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'))) {
      return { valid: false, reason: 'invalid_url' }
    }
  } catch {
    return { valid: false, reason: 'invalid_url' }
  }
  if (/^sb_publishable_[A-Za-z0-9_-]{16,}$/.test(key)) return { valid: true, url, key }
  const segments = key.split('.')
  if (segments.length !== 3 || !segments.every((part) => /^[A-Za-z0-9_-]+$/.test(part))) {
    return { valid: false, reason: 'invalid_public_key' }
  }
  try {
    const decode = (part: string) => {
      const base64 = part.replace(/-/g, '+').replace(/_/g, '/')
      return JSON.parse(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')))
    }
    const header = decode(segments[0]!) as Record<string, unknown>
    const payload = decode(segments[1]!) as Record<string, unknown>
    if (header.alg !== 'HS256' || payload.role !== 'anon') return { valid: false, reason: 'invalid_public_key' }
    if (projectRef && typeof payload.ref === 'string' && payload.ref.toLowerCase() !== projectRef) {
      return { valid: false, reason: 'project_mismatch' }
    }
    return { valid: true, url, key }
  } catch {
    return { valid: false, reason: 'invalid_public_key' }
  }
}

const buildTimeConfig = validateSupabaseBrowserConfig(buildTimeUrl, buildTimeAnonKey)
export const isSupabaseConfigured = buildTimeConfig.valid

function makeClient(url: string, anonKey: string): SupabaseClient {
  return createClient(url, anonKey, {
    auth: {
      flowType: 'pkce',
      persistSession: true,
      autoRefreshToken: true,
      // AuthCallbackPage is the single owner of OAuth callback processing so URL params
      // are never consumed or stripped prematurely before exchangeCodeForSession runs.
      detectSessionInUrl: false,
    },
  })
}

let activeClient: SupabaseClient | null =
  buildTimeConfig.valid ? makeClient(buildTimeConfig.url!, buildTimeConfig.key!) : null
let activeConfig = buildTimeConfig.valid ? `${buildTimeConfig.url}\n${buildTimeConfig.key}` : null

export function getSupabaseClient(): SupabaseClient | null {
  return activeClient
}

export function initSupabaseClient(url: string, anonKey: string): SupabaseClient | null {
  const checked = validateSupabaseBrowserConfig(url, anonKey)
  if (!checked.valid) return null
  const nextConfig = `${checked.url}\n${checked.key}`
  if (activeClient && activeConfig === nextConfig) return activeClient
  activeClient = makeClient(checked.url!, checked.key!)
  activeConfig = nextConfig
  return activeClient
}

export interface OAuthCallbackParams {
  code: string | null
  accessToken: string | null
  refreshToken: string | null
  error: string | null
}

export function parseOAuthCallbackParams(search: string, hash: string): OAuthCallbackParams {
  const queryParams = new URLSearchParams(search)
  const hashParams = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash)

  const error =
    queryParams.get('error_description') ||
    queryParams.get('error') ||
    hashParams.get('error_description') ||
    hashParams.get('error')

  return {
    code: queryParams.get('code'),
    accessToken: hashParams.get('access_token'),
    refreshToken: hashParams.get('refresh_token'),
    error,
  }
}

const inFlightExchanges = new Map<string, Promise<{ session: Session | null; error: string | null }>>()

/**
 * Single-owner OAuth callback processor. Handles both PKCE (`?code=...`) and implicit-flow
 * (`#access_token=...&refresh_token=...`) callbacks exactly once, deduplicating across
 * React StrictMode double-invocations.
 */
export function completeOAuthCallback(
  client: SupabaseClient,
  params: OAuthCallbackParams,
  timeoutMs = 12_000,
): Promise<{ session: Session | null; error: string | null }> {
  if (params.error) {
    return Promise.resolve({ session: null, error: params.error })
  }

  const key = params.code ?? (params.accessToken ? `implicit:${params.accessToken.slice(0, 16)}` : '__existing__')
  const existing = inFlightExchanges.get(key)
  if (existing) return existing

  const promise = (async (): Promise<{ session: Session | null; error: string | null }> => {
    const withTimeout = <T,>(p: Promise<T>): Promise<T> =>
      Promise.race([
        p,
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Authentication timed out. Please try again.')), timeoutMs)),
      ])

    try {
      if (params.code) {
        const { data: exchanged, error: exchangeErr } = await withTimeout(client.auth.exchangeCodeForSession(params.code))
        if (exchangeErr) {
          const { data: current } = await withTimeout(client.auth.getSession())
          if (current.session) {
            return { session: current.session, error: null }
          }
          return { session: null, error: exchangeErr.message }
        }
        return { session: exchanged.session, error: null }
      }

      if (params.accessToken && params.refreshToken) {
        const { data: setRes, error: setErr } = await withTimeout(
          client.auth.setSession({
            access_token: params.accessToken,
            refresh_token: params.refreshToken,
          }),
        )
        if (setErr) {
          return { session: null, error: setErr.message }
        }
        return { session: setRes.session, error: null }
      }

      const { data: current, error: sessionErr } = await withTimeout(client.auth.getSession())
      if (current.session) {
        return { session: current.session, error: null }
      }
      if (sessionErr) {
        return { session: null, error: sessionErr.message }
      }
      return { session: null, error: 'No authorization code or session tokens were found in the callback URL.' }
    } catch (err) {
      return { session: null, error: err instanceof Error ? err.message : 'Unable to complete OAuth sign-in.' }
    }
  })()

  inFlightExchanges.set(key, promise)
  return promise
}

export function resetOAuthExchangeCacheForTests(): void {
  inFlightExchanges.clear()
}
