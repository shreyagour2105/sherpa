import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { LandingPage } from './LandingPage'

afterEach(cleanup)

describe('LandingPage', () => {
  it('leads with one headline and links to the working CAD lesson', () => {
    render(<LandingPage />, { wrapper: MemoryRouter })
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Stop watching tutorials. Let Ecto show you.')
    expect(screen.getByRole('link', { name: 'Build your first 3D part' })).toHaveAttribute('href', '/lessons/cad-sketch-extrude')
    expect(screen.getByRole('link', { name: 'Browse all 12 courses' })).toHaveAttribute('href', '/courses')
  })
})
