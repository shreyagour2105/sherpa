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
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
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

const inFlightExchanges = new Map<string, Promise<{ session: Session | null; error: string | null }>>()

/**
 * Completes an OAuth callback safely without duplicate PKCE exchanges under React StrictMode
 * or when `detectSessionInUrl: true` has already exchanged the authorization code.
 */
export function completeOAuthCallback(
  client: SupabaseClient,
  code: string | null,
  timeoutMs = 12_000,
): Promise<{ session: Session | null; error: string | null }> {
  const key = code ?? '__no_code__'
  const existing = inFlightExchanges.get(key)
  if (existing) return existing

  const promise = (async (): Promise<{ session: Session | null; error: string | null }> => {
    const withTimeout = <T,>(p: Promise<T>): Promise<T> =>
      Promise.race([
        p,
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Authentication timed out. Please try again.')), timeoutMs)),
      ])

    try {
      const { data: current, error: sessionErr } = await withTimeout(client.auth.getSession())
      if (current.session) {
        return { session: current.session, error: null }
      }
      if (code) {
        const { data: exchanged, error: exchangeErr } = await withTimeout(client.auth.exchangeCodeForSession(code))
        if (exchangeErr) {
          // If detectSessionInUrl raced and already consumed the code, check getSession() one more time.
          const { data: retrySession } = await withTimeout(client.auth.getSession())
          if (retrySession.session) {
            return { session: retrySession.session, error: null }
          }
          return { session: null, error: exchangeErr.message }
        }
        return { session: exchanged.session, error: null }
      }
      if (sessionErr) {
        return { session: null, error: sessionErr.message }
      }
      return { session: null, error: null }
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
