import { API_ROUTES, type AuthSessionResponse } from '@sherpa/shared'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../features/auth/AuthContext'
import { completeOAuthCallback, getSupabaseClient, parseOAuthCallbackParams } from '../services/supabase'

const CALLBACK_TIMEOUT_MS = 12_000

async function verifySessionWithBackend(accessToken: string, timeoutMs = 8_000): Promise<{ ok: boolean; error?: string }> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(API_ROUTES.authSession.path, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: controller.signal,
    })
    if (res.status === 401 || res.status === 403) {
      return { ok: false, error: 'Your session was rejected by the server. Please sign in again.' }
    }
    if (!res.ok) {
      return { ok: false, error: 'Unable to verify your session with the Sherpa server.' }
    }
    const data = (await res.json()) as AuthSessionResponse
    if (!data.authenticated) {
      return { ok: false, error: 'Server could not verify your authentication token. Please sign in again.' }
    }
    return { ok: true }
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { ok: false, error: 'Session verification timed out. Please try again.' }
    }
    return { ok: false, error: 'Network error while verifying your session. Please try again.' }
  } finally {
    clearTimeout(timer)
  }
}

export function AuthCallbackPage() {
  const { isAuthenticated, accessToken, loading, supabaseConfigured, signInWithGoogle, signOut } = useAuth()
  const navigate = useNavigate()
  const [initialParams] = useState(() => parseOAuthCallbackParams(window.location.search, window.location.hash))
  const [callbackError, setCallbackError] = useState<string | null>(() => initialParams.error)
  const [resolvedToken, setResolvedToken] = useState<string | null>(null)
  const verifiedTokenRef = useRef<string | null>(null)

  const effectiveToken = accessToken ?? resolvedToken
  const effectiveError =
    callbackError ?? (!loading && !supabaseConfigured ? 'Supabase OAuth is not configured in this environment.' : null)
  const verifyingBackend = Boolean((isAuthenticated || resolvedToken) && effectiveToken && !effectiveError)

  // Hard ceiling so the callback page can never spin indefinitely.
  useEffect(() => {
    if (effectiveError) return
    const timer = setTimeout(() => {
      setCallbackError((prev) => prev ?? 'Sign-in timed out while verifying your session. Please try again.')
    }, CALLBACK_TIMEOUT_MS)
    return () => clearTimeout(timer)
  }, [effectiveError])

  // Step 1: Single-owner callback processing after AuthProvider initialization finishes.
  useEffect(() => {
    if (effectiveError || loading || !supabaseConfigured) return
    if (isAuthenticated && accessToken) return

    const client = getSupabaseClient()
    if (!client) return

    let active = true
    void completeOAuthCallback(client, initialParams, CALLBACK_TIMEOUT_MS).then(({ session, error }) => {
      if (!active) return
      if (error) {
        setCallbackError(error)
        return
      }
      if (!session) {
        setCallbackError('Supabase did not return a session after callback processing. Please try signing in again.')
        return
      }
      // Clean OAuth query/hash parameters only after the session is established.
      if (window.location.search || window.location.hash) {
        window.history.replaceState({}, '', '/auth/callback')
      }
      setResolvedToken(session.access_token)
    })

    return () => {
      active = false
    }
  }, [effectiveError, loading, supabaseConfigured, isAuthenticated, accessToken, initialParams])

  // Step 2: Verify the established access token with the backend and redirect to /dashboard.
  useEffect(() => {
    if (effectiveError || !effectiveToken) return
    if (verifiedTokenRef.current === effectiveToken) return
    verifiedTokenRef.current = effectiveToken

    let active = true
    void verifySessionWithBackend(effectiveToken).then(async (result) => {
      if (!active) return
      if (!result.ok) {
        await signOut()
        if (active) {
          setCallbackError(result.error ?? 'Session verification failed.')
        }
        return
      }
      navigate('/dashboard', { replace: true })
    })

    return () => {
      active = false
    }
  }, [effectiveError, effectiveToken, signOut, navigate])

  return (
    <main className="min-h-screen flex items-center justify-center bg-[var(--bg)] text-[var(--ink)] p-6">
      <div className="max-w-md w-full rounded-xl border border-[var(--line)] bg-[var(--surface)] p-6 space-y-4 text-center">
        {effectiveError ? (
          <>
            <h1 className="text-lg font-semibold">Sign-in could not be completed</h1>
            <p role="alert" className="text-sm text-[var(--ink-2)]">
              {effectiveError}
            </p>
            <div className="flex items-center justify-center gap-3 pt-1">
              <Link
                to="/login"
                className="inline-flex items-center justify-center rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white hover:opacity-90"
              >
                Back to sign in
              </Link>
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="inline-flex items-center justify-center rounded-lg border border-[var(--line)] px-4 py-2 text-sm font-medium text-[var(--ink)] hover:bg-[var(--bg-subtle)]"
              >
                Retry Google sign-in
              </button>
            </div>
          </>
        ) : (
          <>
            <h1 className="text-lg font-semibold">Completing sign-in…</h1>
            <p className="text-sm text-[var(--ink-2)]">
              {verifyingBackend ? 'Verifying your session with the Sherpa server…' : 'Completing authentication with Supabase…'}
            </p>
          </>
        )}
      </div>
    </main>
  )
}
