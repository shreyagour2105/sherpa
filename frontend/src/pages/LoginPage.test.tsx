import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { AuthProvider } from '../features/auth/AuthContext'
import { LoginPage } from './LoginPage'

afterEach(() => cleanup())

describe('LoginPage', () => {
  it('renders SketchMind split-screen auth with Google OAuth, email form, and guest access', () => {
    render(
      <MemoryRouter>
        <AuthProvider>
          <LoginPage />
        </AuthProvider>
      </MemoryRouter>,
    )

    expect(screen.getAllByText('Sherpa 2.0').length).toBeGreaterThan(0)
    expect(screen.getByRole('heading', { name: 'Sign in to Sherpa' })).toBeTruthy()
    expect(screen.getByRole('button', { name: /continue with google/i })).toBeTruthy()
    expect(screen.getByRole('button', { name: /continue as guest/i })).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: /need an account\? sign up/i }))
    expect(screen.getByRole('heading', { name: 'Create your account' })).toBeTruthy()
    expect(screen.getByLabelText(/full name/i)).toBeTruthy()
  })
})
