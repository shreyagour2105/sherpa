import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../features/auth/AuthContext'
import { getSupabaseClient } from '../services/supabase'

export function AuthCallbackPage() {
  const { isAuthenticated, loading, supabaseConfigured } = useAuth()
  const navigate = useNavigate()
  const [callbackError, setCallbackError] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search)
    return params.get('error_description') || params.get('error')
  })

  useEffect(() => {
    if (callbackError) return

    const client = getSupabaseClient()
    if (!client) {
      return
    }

    const params = new URLSearchParams(window.location.search)
    const code = params.get('code')
    if (code) {
      client.auth
        .exchangeCodeForSession(code)
        .then(({ error }) => {
          if (error) {
            setCallbackError(error.message)
          } else {
            navigate('/account', { replace: true })
          }
        })
        .catch(() => setCallbackError('Unable to complete OAuth sign-in.'))
      return
    }

    if (!loading && isAuthenticated) {
      navigate('/account', { replace: true })
    }
  }, [callbackError, isAuthenticated, loading, supabaseConfigured, navigate])

  useEffect(() => {
    if (!loading && isAuthenticated && !callbackError) {
      navigate('/account', { replace: true })
    }
  }, [loading, isAuthenticated, callbackError, navigate])

  const effectiveError = callbackError ?? (!loading && !supabaseConfigured ? 'Supabase OAuth is not configured in this environment.' : null)

  return (
    <main className="min-h-screen flex items-center justify-center bg-[var(--bg)] text-[var(--ink)] p-6">
      <div className="max-w-md w-full rounded-xl border border-[var(--line)] bg-[var(--surface)] p-6 space-y-4 text-center">
        {effectiveError ? (
          <>
            <h1 className="text-lg font-semibold">Sign-in could not be completed</h1>
            <p className="text-sm text-[var(--ink-2)]">{effectiveError}</p>
            <Link
              to="/login"
              className="inline-flex items-center justify-center rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white"
            >
              Back to sign in
            </Link>
          </>
        ) : (
          <>
            <h1 className="text-lg font-semibold">Completing sign-in…</h1>
            <p className="text-sm text-[var(--ink-2)]">Verifying your session with Sherpa.</p>
          </>
        )}
      </div>
    </main>
  )
}
