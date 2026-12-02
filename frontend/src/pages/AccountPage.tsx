import { useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AppShell } from '../components/AppShell'
import { useAuth } from '../features/auth/AuthContext'

export function AccountPage() {
  const { user, loading, isAuthenticated, accountProgress, signOut, refreshAccountProgress } = useAuth()
  const navigate = useNavigate()

  useEffect(() => {
    if (!loading && !isAuthenticated) {
      navigate('/login', { replace: true, state: { from: '/account' } })
    }
  }, [loading, isAuthenticated, navigate])

  if (loading || !user) {
    return (
      <AppShell title="Account">
        <div className="p-8 text-sm text-[var(--ink-2)]">Loading account…</div>
      </AppShell>
    )
  }

  return (
    <AppShell title="Account">
      <div className="max-w-3xl mx-auto p-6 sm:p-8 space-y-6">
        <section className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            {user.avatarUrl ? (
              <img src={user.avatarUrl} alt={user.name ?? 'User avatar'} className="h-14 w-14 rounded-full object-cover border border-[var(--line)]" />
            ) : (
              <div className="h-14 w-14 rounded-full bg-[var(--accent)] text-white grid place-items-center text-lg font-semibold">
                {(user.name?.[0] ?? user.email?.[0] ?? 'S').toUpperCase()}
              </div>
            )}
            <div>
              <h1 className="text-xl font-semibold text-[var(--ink)]">{user.name ?? user.email ?? 'Sherpa Learner'}</h1>
              <p className="text-sm text-[var(--ink-2)]">{user.email ?? 'Signed in'}</p>
              <span className="mt-1 inline-block rounded-full border border-[var(--line)] px-2.5 py-0.5 text-xs text-[var(--ink-2)]">
                Provider: {user.provider}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => void refreshAccountProgress()}
              className="rounded-lg border border-[var(--line)] px-3.5 py-2 text-sm font-medium text-[var(--ink)] hover:bg-[var(--bg-subtle)]"
            >
              Sync progress
            </button>
            <button
              type="button"
              onClick={() => void signOut()}
              className="rounded-lg bg-[var(--accent)] px-3.5 py-2 text-sm font-medium text-white hover:opacity-90"
            >
              Sign out
            </button>
          </div>
        </section>

        <section className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[var(--ink)]">Synced Learning Progress</h2>
            <span className="text-sm font-medium text-[var(--accent)]">
              {accountProgress?.totalXp ?? 0} XP
            </span>
          </div>
          {accountProgress && accountProgress.records.length > 0 ? (
            <ul className="divide-y divide-[var(--line)]">
              {accountProgress.records.map((record) => (
                <li key={record.itemId} className="py-2.5 flex items-center justify-between text-sm">
                  <span className="font-medium text-[var(--ink)]">{record.itemId}</span>
                  <span className="text-[var(--ink-2)]">
                    {record.kind} · +{record.xp} XP
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-[var(--ink-2)]">
              No synced completions yet.{' '}
              <Link to="/courses" className="text-[var(--accent)] hover:underline">
                Browse courses
              </Link>{' '}
              to earn XP.
            </p>
          )}
        </section>
      </div>
    </AppShell>
  )
}
