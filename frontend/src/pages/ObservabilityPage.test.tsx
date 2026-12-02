import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ObservabilityPage } from './ObservabilityPage'

beforeEach(() => {
  window.sessionStorage.clear()
})

afterEach(cleanup)

describe('ObservabilityPage', () => {
  it('gates the live data behind the server access token', () => {
    render(
      <MemoryRouter>
        <ObservabilityPage />
      </MemoryRouter>,
    )
    expect(screen.getByRole('heading', { name: 'Observability access' })).toBeInTheDocument()
    expect(screen.getByLabelText('Access token')).toHaveAttribute('type', 'password')
    expect(screen.getByRole('button', { name: 'Open dashboard' })).toBeDisabled()
    expect(screen.getByText(/never included in the frontend bundle/i)).toBeInTheDocument()
  })
})
