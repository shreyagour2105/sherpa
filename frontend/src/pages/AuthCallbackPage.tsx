import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../features/auth/AuthContext'
import { supabase } from '../services/supabase'

export function AuthCallbackPage() {
  const { isAuthenticated, loading } = useAuth()
  const navigate = useNavigate()
  const [callbackError, setCallbackError] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search)
    const err = params.get('error_description') || params.get('error')
    if (err) return err
    if (!supabase) return 'Supabase OAuth is not configured in this environment.'
    return null
  })

  useEffect(() => {
    if (callbackError || !supabase) return

    const params = new URLSearchParams(window.location.search)
    const code = params.get('code')
    if (code) {
      supabase.auth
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
  }, [callbackError, isAuthenticated, loading, navigate])

  useEffect(() => {
    if (!loading && isAuthenticated && !callbackError) {
      navigate('/account', { replace: true })
    }
  }, [loading, isAuthenticated, callbackError, navigate])

  return (
    <main className="min-h-screen flex items-center justify-center bg-[var(--bg)] text-[var(--ink)] p-6">
      <div className="max-w-md w-full rounded-xl border border-[var(--line)] bg-[var(--surface)] p-6 space-y-4 text-center">
        {callbackError ? (
          <>
            <h1 className="text-lg font-semibold">Sign-in could not be completed</h1>
            <p className="text-sm text-[var(--ink-2)]">{callbackError}</p>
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
