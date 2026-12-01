import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { LandingPage } from './LandingPage'

afterEach(cleanup)

describe('LandingPage', () => {
  it('has one headline, a CTA into the working CAD lesson and the required sections', () => {
    render(<LandingPage />, { wrapper: MemoryRouter })
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('link', { name: 'Start the 3D CAD course' })).toHaveAttribute('href', '/learn/cad-orientation')
    for (const name of ['Meet Ecto', 'How guided learning works', 'Start with 3D CAD', 'Turn a lecture into a lesson', 'Technical education anyone can start']) {
      expect(screen.getByRole('heading', { level: 2, name })).toBeInTheDocument()
    }
    const nav = screen.getByRole('navigation', { name: 'Main' })
    expect(nav).toHaveTextContent('Explore courses')
    expect(nav).toHaveTextContent('About')
    expect(nav).toHaveTextContent('Start learning')
  })
})
