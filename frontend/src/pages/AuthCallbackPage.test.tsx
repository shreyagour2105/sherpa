import { cleanup, render, screen, waitFor } from '@testing-library/react'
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
    signInWithGoogle: vi.fn(),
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
  it('verifies session with backend and redirects to /dashboard on success', async () => {
    mockAuthState({
      isAuthenticated: true,
      accessToken: 'valid-jwt-token',
      user: { id: 'u1', email: 'a@example.com', name: 'Alice', avatarUrl: null, provider: 'google' },
    })

    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ authenticated: true, guest: false, user: { id: 'u1', email: 'a@example.com', name: 'Alice', avatarUrl: null, provider: 'google' } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    ) as typeof fetch

    render(
      <MemoryRouter initialEntries={['/auth/callback?code=ok']}>
        <Routes>
          <Route path="/auth/callback" element={<AuthCallbackPage />} />
          <Route path="/dashboard" element={<h1>Dashboard Destination</h1>} />
        </Routes>
      </MemoryRouter>,
    )

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Dashboard Destination' })).toBeTruthy()
    })
  })

  it('deduplicates PKCE code exchange under React StrictMode', async () => {
    mockAuthState({ isAuthenticated: false, accessToken: null })
    const exchangeCodeForSession = vi.fn().mockResolvedValue({ data: { session: { access_token: 'tok' } }, error: null })
    const getSession = vi.fn().mockResolvedValue({ data: { session: null }, error: null })
    vi.spyOn(supabaseModule, 'getSupabaseClient').mockReturnValue({
      auth: { getSession, exchangeCodeForSession },
    } as unknown as NonNullable<ReturnType<typeof supabaseModule.getSupabaseClient>>)

    render(
      <StrictMode>
        <MemoryRouter initialEntries={['/auth/callback?code=strict-code']}>
          <AuthCallbackPage />
        </MemoryRouter>
      </StrictMode>,
    )

    await waitFor(() => {
      expect(exchangeCodeForSession).toHaveBeenCalledTimes(1)
    })
  })

  it('signs out and shows recoverable error when backend rejects token', async () => {
    const signOut = vi.fn().mockResolvedValue(undefined)
    mockAuthState({
      isAuthenticated: true,
      accessToken: 'expired-jwt',
      signOut,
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
    expect(screen.getByRole('link', { name: /back to sign in/i })).toBeTruthy()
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
    expect(screen.getByRole('button', { name: /try again/i })).toBeTruthy()
  })

  it('never hangs when no session is returned and shows recoverable error', async () => {
    mockAuthState({ isAuthenticated: false, accessToken: null })
    const getSession = vi.fn().mockResolvedValue({ data: { session: null }, error: null })
    const exchangeCodeForSession = vi.fn().mockResolvedValue({ data: { session: null }, error: { message: 'Invalid PKCE verifier' } })
    vi.spyOn(supabaseModule, 'getSupabaseClient').mockReturnValue({
      auth: { getSession, exchangeCodeForSession },
    } as unknown as NonNullable<ReturnType<typeof supabaseModule.getSupabaseClient>>)

    render(
      <MemoryRouter initialEntries={['/auth/callback?code=bad-code']}>
        <AuthCallbackPage />
      </MemoryRouter>,
    )

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('Invalid PKCE verifier')
    })
  })
})
