import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { StrictMode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as authModule from '../features/auth/AuthContext'
import * as supabaseModule from '../services/supabase'
import { AuthCallbackPage } from './AuthCallbackPage'

const originalFetch = globalThis.fetch

beforeEach(() => {
  supabaseModule.resetOAuthExchangeCacheForTests()
  window.history.replaceState({}, '', '/auth/callback?code=test-oauth-code')
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  globalThis.fetch = originalFetch
  window.history.replaceState({}, '', '/')
})

function mockAuthState(overrides: Partial<ReturnType<typeof authModule.useAuth>>) {
  vi.spyOn(authModule, 'useAuth').mockReturnValue({
    user: null,
    accessToken: null,
    loading: false,
    isGuest: false,
    isAuthenticated: false,
    supabaseConfigured: true,
    sessionExpired: false,
    error: null,
    accountProgress: null,
    signInWithGoogle: vi.fn().mockResolvedValue(undefined),
    signInWithEmail: vi.fn(),
    signUpWithEmail: vi.fn(),
    continueAsGuest: vi.fn(),
    signOut: vi.fn().mockResolvedValue(undefined),
    clearError: vi.fn(),
    refreshAccountProgress: vi.fn(),
    ...overrides,
  })
}

describe('AuthCallbackPage', () => {
  it('exchanges PKCE code, verifies with backend, cleans URL, and redirects to /dashboard', async () => {
    mockAuthState({ isAuthenticated: false, accessToken: null })

    const exchangeCodeForSession = vi.fn().mockResolvedValue({ data: { session: { access_token: 'pkce-jwt' } }, error: null })
    vi.spyOn(supabaseModule, 'getSupabaseClient').mockReturnValue({
      auth: { exchangeCodeForSession },
    } as unknown as NonNullable<ReturnType<typeof supabaseModule.getSupabaseClient>>)

    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          authenticated: true,
          guest: false,
          user: { id: 'u1', email: 'a@example.com', name: 'Alice', avatarUrl: null, provider: 'google' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    ) as typeof fetch

    render(
      <MemoryRouter initialEntries={['/auth/callback?code=test-oauth-code']}>
        <Routes>
          <Route path="/auth/callback" element={<AuthCallbackPage />} />
          <Route path="/dashboard" element={<h1>Dashboard Destination</h1>} />
        </Routes>
      </MemoryRouter>,
    )

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Dashboard Destination' })).toBeTruthy()
    })
    expect(exchangeCodeForSession).toHaveBeenCalledWith('test-oauth-code')
    expect(window.location.search).toBe('')
  })

  it('handles implicit-flow hash tokens and redirects to /dashboard', async () => {
    window.history.replaceState({}, '', '/auth/callback#access_token=imp-access&refresh_token=imp-refresh')
    mockAuthState({ isAuthenticated: false, accessToken: null })

    const setSession = vi.fn().mockResolvedValue({ data: { session: { access_token: 'imp-access' } }, error: null })
    vi.spyOn(supabaseModule, 'getSupabaseClient').mockReturnValue({
      auth: { setSession },
    } as unknown as NonNullable<ReturnType<typeof supabaseModule.getSupabaseClient>>)

    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ authenticated: true, guest: false, user: { id: 'u2', email: 'b@example.com', name: 'Bob', avatarUrl: null, provider: 'google' } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    ) as typeof fetch

    render(
      <MemoryRouter initialEntries={['/auth/callback']}>
        <Routes>
          <Route path="/auth/callback" element={<AuthCallbackPage />} />
          <Route path="/dashboard" element={<h1>Dashboard Destination</h1>} />
        </Routes>
      </MemoryRouter>,
    )

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Dashboard Destination' })).toBeTruthy()
    })
    expect(setSession).toHaveBeenCalledWith({ access_token: 'imp-access', refresh_token: 'imp-refresh' })
  })

  it('deduplicates PKCE code exchange under React StrictMode', async () => {
    mockAuthState({ isAuthenticated: false, accessToken: null })
    const exchangeCodeForSession = vi.fn().mockResolvedValue({ data: { session: { access_token: 'tok' } }, error: null })
    vi.spyOn(supabaseModule, 'getSupabaseClient').mockReturnValue({
      auth: { exchangeCodeForSession },
    } as unknown as NonNullable<ReturnType<typeof supabaseModule.getSupabaseClient>>)

    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ authenticated: true, guest: false, user: { id: 'u1', email: 'a@example.com', name: 'Alice', avatarUrl: null, provider: 'google' } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    ) as typeof fetch

    render(
      <StrictMode>
        <MemoryRouter initialEntries={['/auth/callback?code=strict-code']}>
          <Routes>
            <Route path="/auth/callback" element={<AuthCallbackPage />} />
            <Route path="/dashboard" element={<h1>Dashboard Destination</h1>} />
          </Routes>
        </MemoryRouter>
      </StrictMode>,
    )

    await waitFor(() => {
      expect(exchangeCodeForSession).toHaveBeenCalledTimes(1)
    })
  })

  it('reports missing-session failure when callback has neither code nor tokens', async () => {
    window.history.replaceState({}, '', '/auth/callback')
    mockAuthState({ isAuthenticated: false, accessToken: null })
    const getSession = vi.fn().mockResolvedValue({ data: { session: null }, error: null })
    vi.spyOn(supabaseModule, 'getSupabaseClient').mockReturnValue({
      auth: { getSession },
    } as unknown as NonNullable<ReturnType<typeof supabaseModule.getSupabaseClient>>)

    render(
      <MemoryRouter initialEntries={['/auth/callback']}>
        <AuthCallbackPage />
      </MemoryRouter>,
    )

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('No authorization code or session tokens were found')
    })
  })

  it('signs out on backend rejection and starts fresh OAuth on retry', async () => {
    const signOut = vi.fn().mockResolvedValue(undefined)
    const signInWithGoogle = vi.fn().mockResolvedValue(undefined)
    mockAuthState({
      isAuthenticated: true,
      accessToken: 'expired-jwt',
      signOut,
      signInWithGoogle,
    })

    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ authenticated: false, guest: true, user: null }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    ) as typeof fetch

    render(
      <MemoryRouter initialEntries={['/auth/callback']}>
        <AuthCallbackPage />
      </MemoryRouter>,
    )

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('Server could not verify your authentication token')
    })
    expect(signOut).toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: /retry google sign-in/i }))
    expect(signInWithGoogle).toHaveBeenCalledTimes(1)
  })

  it('shows recoverable network error when backend verification fails', async () => {
    const signOut = vi.fn().mockResolvedValue(undefined)
    mockAuthState({
      isAuthenticated: true,
      accessToken: 'valid-jwt',
      signOut,
    })

    globalThis.fetch = vi.fn().mockRejectedValue(new Error('Network down')) as typeof fetch

    render(
      <MemoryRouter initialEntries={['/auth/callback']}>
        <AuthCallbackPage />
      </MemoryRouter>,
    )

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('Network error while verifying your session')
    })
    expect(screen.getByRole('button', { name: /retry google sign-in/i })).toBeTruthy()
  })
})
