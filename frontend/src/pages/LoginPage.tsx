import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../features/auth/AuthContext'

export function LoginPage() {
  const {
    isAuthenticated,
    loading,
    supabaseConfigured,
    sessionExpired,
    error,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    continueAsGuest,
    clearError,
  } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const from = (location.state as { from?: string } | null)?.from ?? '/dashboard'

  useEffect(() => {
    if (!loading && isAuthenticated) {
      navigate(from, { replace: true })
    }
  }, [loading, isAuthenticated, navigate, from])

  const handleGoogle = async () => {
    setNotice(null)
    setSubmitting(true)
    try {
      await signInWithGoogle()
    } finally {
      setSubmitting(false)
    }
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    clearError()
    setNotice(null)
    setSubmitting(true)
    try {
      if (mode === 'signin') {
        const ok = await signInWithEmail(email, password)
        if (ok) navigate(from, { replace: true })
      } else {
        const result = await signUpWithEmail(email, password, name)
        if (result.ok && result.needsConfirmation) {
          setNotice('Account created. Check your email to confirm your address before signing in.')
        } else if (result.ok) {
          navigate(from, { replace: true })
        }
      }
    } finally {
      setSubmitting(false)
    }
  }

  const handleGuest = () => {
    continueAsGuest()
    navigate(from, { replace: true })
  }

  return (
    <main className="min-h-screen grid lg:grid-cols-2 bg-[var(--bg)] text-[var(--ink)]">
      {/* Left: SketchMind-inspired editorial brand panel */}
      <section className="hidden lg:flex flex-col justify-between p-12 bg-[var(--bg-subtle)] border-r border-[var(--line)]">
        <div>
          <Link to="/" className="inline-flex items-center gap-2.5 text-lg font-semibold tracking-tight text-[var(--ink)]">
            <span className="h-8 w-8 rounded-lg bg-[var(--accent)] text-white grid place-items-center text-sm font-bold">S</span>
            Sherpa 2.0
          </Link>
        </div>

        <div className="max-w-md space-y-6">
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--accent)]">
            Interactive Engineering Studio
          </p>
          <h1 className="text-3xl font-semibold tracking-tight leading-tight">
            Learn CAD, Digital Electronics, Git, and MATLAB by actually building.
          </h1>
          <p className="text-sm text-[var(--ink-2)] leading-relaxed">
            Sign in with Google or email to sync your XP, completed labs, and skill badges across devices—or jump straight in as a guest.
          </p>
          <ul className="space-y-2.5 text-sm text-[var(--ink-2)]">
            <li className="flex items-center gap-2.5">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
              43+ interactive lessons, challenge labs, and final projects
            </li>
            <li className="flex items-center gap-2.5">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
              Ecto AI engineering tutor with voice &amp; simulator diagnostics
            </li>
            <li className="flex items-center gap-2.5">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
              Automatic guest-to-account progress migration
            </li>
          </ul>
        </div>

        <p className="text-xs text-[var(--ink-3)]">
          Protected by Supabase Auth &amp; Row-Level Security
        </p>
      </section>

      {/* Right: Auth form */}
      <section className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-6">
          <div className="lg:hidden">
            <Link to="/" className="inline-flex items-center gap-2 text-base font-semibold text-[var(--ink)]">
              <span className="h-7 w-7 rounded-lg bg-[var(--accent)] text-white grid place-items-center text-xs font-bold">S</span>
              Sherpa 2.0
            </Link>
          </div>

          <div className="space-y-1.5">
            <h2 className="text-2xl font-semibold tracking-tight">
              {mode === 'signin' ? 'Sign in to Sherpa' : 'Create your account'}
            </h2>
            <p className="text-sm text-[var(--ink-2)]">
              {mode === 'signin'
                ? 'Sync your engineering progress and skill badges.'
                : 'Start tracking XP, streaks, and course completions.'}
            </p>
          </div>

          {sessionExpired && (
            <div role="status" className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-[var(--ink)]">
              Your session expired. Please sign in again to continue syncing your progress.
            </div>
          )}

          {error && (
            <div role="alert" className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-600 dark:text-red-300">
              {error}
            </div>
          )}

          {notice && (
            <div role="status" className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
              {notice}
            </div>
          )}

          <button
            type="button"
            onClick={handleGoogle}
            disabled={submitting}
            className="w-full flex items-center justify-center gap-3 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-4 py-2.5 text-sm font-medium text-[var(--ink)] hover:bg-[var(--bg-subtle)] transition disabled:opacity-60"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
              />
            </svg>
            Continue with Google
          </button>

          {!supabaseConfigured && (
            <p className="text-xs text-[var(--ink-3)]">
              Supabase OAuth is not configured in this environment. Guest access is ready immediately.
            </p>
          )}

          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t border-[var(--line)]" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-[var(--bg)] px-2 text-[var(--ink-3)]">or with email</span>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <div className="space-y-1">
                <label htmlFor="auth-name" className="block text-xs font-medium text-[var(--ink-2)]">
                  Full name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ada Lovelace"
                  className="w-full rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                />
              </div>
            )}

            <div className="space-y-1">
              <label htmlFor="auth-email" className="block text-xs font-medium text-[var(--ink-2)]">
                Email address
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="auth-password" className="block text-xs font-medium text-[var(--ink-2)]">
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-medium text-white hover:opacity-90 transition disabled:opacity-60"
            >
              {submitting ? 'Please wait...' : mode === 'signin' ? 'Sign in' : 'Create account'}
            </button>
          </form>

          <div className="flex items-center justify-between text-xs text-[var(--ink-2)]">
            <button
              type="button"
              onClick={() => {
                clearError()
                setNotice(null)
                setMode(mode === 'signin' ? 'signup' : 'signin')
              }}
              className="hover:underline"
            >
              {mode === 'signin' ? 'Need an account? Sign up' : 'Already have an account? Sign in'}
            </button>

            <button type="button" onClick={handleGuest} className="font-medium text-[var(--accent)] hover:underline">
              Continue as guest →
            </button>
          </div>

          <p className="text-center text-xs text-[var(--ink-3)]">
            By continuing, you agree to our{' '}
            <Link to="/terms" className="underline hover:text-[var(--ink)]">
              Terms of Service
            </Link>{' '}
            and{' '}
            <Link to="/privacy" className="underline hover:text-[var(--ink)]">
              Privacy Policy
            </Link>
            .
          </p>
        </div>
      </section>
    </main>
  )
}
