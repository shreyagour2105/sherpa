import { API_ROUTES, type AccountProgressResponse, type AuthSessionResponse, type AuthUser, type ProgressRecord } from '@sherpa/shared'
import type { Session, SupabaseClient, User } from '@supabase/supabase-js'
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { getSupabaseClient, initSupabaseClient, isSupabaseConfigured } from '../../services/supabase'

const GUEST_STORAGE_KEY = 'sherpa.auth.guest'
const MIGRATED_PREFIX = 'sherpa.auth.migrated.'

interface AuthContextValue {
  user: AuthUser | null
  accessToken: string | null
  loading: boolean
  isGuest: boolean
  isAuthenticated: boolean
  supabaseConfigured: boolean
  sessionExpired: boolean
  error: string | null
  accountProgress: AccountProgressResponse | null
  signInWithGoogle: () => Promise<void>
  signInWithEmail: (email: string, password: string) => Promise<boolean>
  signUpWithEmail: (email: string, password: string, name?: string) => Promise<{ ok: boolean; needsConfirmation?: boolean }>
  continueAsGuest: () => void
  signOut: () => Promise<void>
  clearError: () => void
  refreshAccountProgress: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

function mapSupabaseUser(user: User): AuthUser {
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>
  const appMeta = (user.app_metadata ?? {}) as Record<string, unknown>
  const name =
    typeof meta.full_name === 'string' && meta.full_name.trim()
      ? meta.full_name.trim()
      : typeof meta.name === 'string' && meta.name.trim()
        ? meta.name.trim()
        : null
  const avatarUrl =
    typeof meta.avatar_url === 'string' && /^https?:\/\//.test(meta.avatar_url) ? meta.avatar_url : null
  const rawProvider = typeof appMeta.provider === 'string' ? appMeta.provider.toLowerCase() : ''

  return {
    id: user.id,
    email: user.email ?? null,
    name,
    avatarUrl,
    provider: rawProvider === 'google' ? 'google' : 'email',
  }
}

function collectGuestProgressEvents(): ProgressRecord[] {
  const events: ProgressRecord[] = []
  try {
    const raw = window.localStorage.getItem('sherpa.progress.v1')
    if (raw) {
      const parsed = JSON.parse(raw) as { completedLessons?: Record<string, string> }
      const completed = parsed?.completedLessons ?? {}
      for (const [itemId, completedAt] of Object.entries(completed)) {
        if (typeof itemId === 'string' && typeof completedAt === 'string') {
          events.push({ itemId, kind: 'lesson', xp: 25, completedAt })
        }
      }
    }
  } catch {
    // Ignore malformed localStorage entries.
  }
  return events.slice(0, 200)
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [accessToken, setAccessToken] = useState<string | null>(null)
  const [supabaseConfigured, setSupabaseConfigured] = useState<boolean>(isSupabaseConfigured)
  const [loading, setLoading] = useState<boolean>(true)
  const [isGuest, setIsGuest] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(GUEST_STORAGE_KEY) === '1'
    } catch {
      return false
    }
  })
  const [sessionExpired, setSessionExpired] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [accountProgress, setAccountProgress] = useState<AccountProgressResponse | null>(null)

  const syncAccountProgress = useCallback(async (token: string, userId: string) => {
    try {
      const migratedKey = `${MIGRATED_PREFIX}${userId}`
      const alreadyMigrated = window.localStorage.getItem(migratedKey) === '1'
      if (!alreadyMigrated) {
        const events = collectGuestProgressEvents()
        if (events.length > 0) {
          await fetch(API_ROUTES.accountProgressSync.path, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ events }),
          })
        }
        window.localStorage.setItem(migratedKey, '1')
      }

      const res = await fetch(API_ROUTES.accountProgress.path, {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (res.status === 401) {
        setSessionExpired(true)
        return
      }
      if (res.ok) {
        setAccountProgress((await res.json()) as AccountProgressResponse)
      }
    } catch {
      // Keep UI usable even if progress sync fails.
    }
  }, [])

  const applySession = useCallback(
    (session: Session | null) => {
      if (session?.user && session.access_token) {
        const mapped = mapSupabaseUser(session.user)
        setUser(mapped)
        setAccessToken(session.access_token)
        setIsGuest(false)
        setSessionExpired(false)
        try {
          window.localStorage.removeItem(GUEST_STORAGE_KEY)
        } catch {
          // ignore
        }
        void syncAccountProgress(session.access_token, mapped.id)
      } else {
        setUser(null)
        setAccessToken(null)
        setAccountProgress(null)
      }
    },
    [syncAccountProgress],
  )

  useEffect(() => {
    let active = true
    let unsubscribe: (() => void) | undefined

    const attachClient = (client: SupabaseClient) => {
      client.auth
        .getSession()
        .then(({ data, error: sessionError }) => {
          if (!active) return
          if (sessionError) {
            setError(sessionError.message)
          }
          applySession(data.session)
          setLoading(false)
        })
        .catch(() => {
          if (!active) return
          setLoading(false)
        })

      const { data: subscription } = client.auth.onAuthStateChange((event, session) => {
        if (!active) return
        if (event === 'TOKEN_REFRESHED' && !session) {
          setSessionExpired(true)
        }
        applySession(session)
        setLoading(false)
      })
      unsubscribe = () => subscription.subscription.unsubscribe()
    }

    const existing = getSupabaseClient()
    if (typeof fetch === 'function') {
      fetch(API_ROUTES.authSession.path)
        .then(async (res) => {
          if (!active) return
          if (!res.ok) {
            setLoading(false)
            return
          }
          const data = (await res.json()) as AuthSessionResponse
          if (data.supabaseConfig) {
            const client = initSupabaseClient(data.supabaseConfig.url, data.supabaseConfig.anonKey)
            if (client) {
              setSupabaseConfigured(true)
              attachClient(client)
              return
            }
            setSupabaseConfigured(false)
            setError('Authentication is temporarily unavailable because the Supabase public configuration is invalid.')
            setLoading(false)
            return
          }
          if (data.supabaseDiagnostic && data.supabaseDiagnostic.status !== 'missing') {
            setSupabaseConfigured(false)
            setError('Authentication is temporarily unavailable because the Supabase public configuration is invalid.')
            setLoading(false)
            return
          }
          if (existing) {
            attachClient(existing)
            return
          }
          setLoading(false)
        })
        .catch(() => {
          if (!active) return
          if (existing) {
            attachClient(existing)
            return
          }
          setLoading(false)
        })
    } else if (existing) {
      attachClient(existing)
    } else {
      Promise.resolve().then(() => {
        if (active) setLoading(false)
      })
    }

    return () => {
      active = false
      unsubscribe?.()
    }
  }, [applySession])

  const signInWithGoogle = useCallback(async () => {
    setError(null)
    const client = getSupabaseClient()
    if (!client) {
      setError('Google sign-in requires a valid Supabase URL and public key. You can continue as a guest.')
      return
    }
    const { error: oauthError } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    })
    if (oauthError) {
      setError(oauthError.message)
    }
  }, [])

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<boolean> => {
      setError(null)
      const client = getSupabaseClient()
      if (!client) {
        setError('Email sign-in requires Supabase configuration. You can continue as a guest.')
        return false
      }
      const { data, error: signInError } = await client.auth.signInWithPassword({ email, password })
      if (signInError) {
        setError(signInError.message)
        return false
      }
      applySession(data.session)
      return true
    },
    [applySession],
  )

  const signUpWithEmail = useCallback(
    async (email: string, password: string, name?: string): Promise<{ ok: boolean; needsConfirmation?: boolean }> => {
      setError(null)
      const client = getSupabaseClient()
      if (!client) {
        setError('Account creation requires Supabase configuration. You can continue as a guest.')
        return { ok: false }
      }
      const { data, error: signUpError } = await client.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback`,
          ...(name?.trim() ? { data: { full_name: name.trim() } } : {}),
        },
      })
      if (signUpError) {
        setError(signUpError.message)
        return { ok: false }
      }
      if (data.session) {
        applySession(data.session)
        return { ok: true }
      }
      return { ok: true, needsConfirmation: true }
    },
    [applySession],
  )

  const continueAsGuest = useCallback(() => {
    setError(null)
    setSessionExpired(false)
    setIsGuest(true)
    try {
      window.localStorage.setItem(GUEST_STORAGE_KEY, '1')
    } catch {
      // ignore
    }
  }, [])

  const signOut = useCallback(async () => {
    setError(null)
    setSessionExpired(false)
    setIsGuest(false)
    try {
      window.localStorage.removeItem(GUEST_STORAGE_KEY)
    } catch {
      // ignore
    }
    const client = getSupabaseClient()
    if (client) {
      await client.auth.signOut()
    }
    setUser(null)
    setAccessToken(null)
    setAccountProgress(null)
  }, [])

  const clearError = useCallback(() => setError(null), [])

  const refreshAccountProgress = useCallback(async () => {
    if (!accessToken || !user) return
    await syncAccountProgress(accessToken, user.id)
  }, [accessToken, user, syncAccountProgress])

  return (
    <AuthContext.Provider
      value={{
        user,
        accessToken,
        loading,
        isGuest,
        isAuthenticated: Boolean(user),
        supabaseConfigured,
        sessionExpired,
        error,
        accountProgress,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        continueAsGuest,
        signOut,
        clearError,
        refreshAccountProgress,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

const DEFAULT_GUEST_AUTH: AuthContextValue = {
  user: null,
  accessToken: null,
  loading: false,
  isGuest: true,
  isAuthenticated: false,
  supabaseConfigured: isSupabaseConfigured,
  sessionExpired: false,
  error: null,
  accountProgress: null,
  signInWithGoogle: async () => {},
  signInWithEmail: async () => false,
  signUpWithEmail: async () => ({ ok: false }),
  continueAsGuest: () => {},
  signOut: async () => {},
  clearError: () => {},
  refreshAccountProgress: async () => {},
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  return useContext(AuthContext) ?? DEFAULT_GUEST_AUTH
}
