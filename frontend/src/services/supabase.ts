import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js'

const buildTimeUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim()
const buildTimeAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim()

function validValue(v: string | undefined): v is string {
  return Boolean(v && !v.startsWith('<'))
}

export const isSupabaseConfigured = validValue(buildTimeUrl) && validValue(buildTimeAnonKey)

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
  validValue(buildTimeUrl) && validValue(buildTimeAnonKey) ? makeClient(buildTimeUrl, buildTimeAnonKey) : null

export function getSupabaseClient(): SupabaseClient | null {
  return activeClient
}

export function initSupabaseClient(url: string, anonKey: string): SupabaseClient | null {
  if (activeClient) return activeClient
  if (!validValue(url) || !validValue(anonKey)) return null
  activeClient = makeClient(url.trim(), anonKey.trim())
  return activeClient
}

export const supabase: SupabaseClient | null = activeClient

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
