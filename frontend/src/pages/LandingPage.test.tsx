import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { LandingPage } from './LandingPage'

afterEach(cleanup)

describe('LandingPage', () => {
  it('has one headline, a CTA into the working CAD lesson and the required sections', () => {
    render(<LandingPage />, { wrapper: MemoryRouter })
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('link', { name: 'Try a lesson now' })).toHaveAttribute('href', '/learn/cad-orientation')
    for (const name of ['Meet Ecto', 'How guided learning works', 'Interactive courses', 'Turn a lecture into a lesson', 'Technical education anyone can start']) {
      expect(screen.getByRole('heading', { level: 2, name })).toBeInTheDocument()
    }
    const nav = screen.getByRole('navigation', { name: 'Main' })
    expect(nav).toHaveTextContent('Explore courses')
    expect(nav).toHaveTextContent('About')
    expect(nav).toHaveTextContent('Start learning')
  })
})

describe('Interactive courses showcase', () => {
  it('has one tab per interactive course and switches with the arrow keys', async () => {
    const { default: userEvent } = await import('@testing-library/user-event')
    render(<LandingPage />, { wrapper: MemoryRouter })
    const tabs = screen.getAllByRole('tab')
    expect(tabs).toHaveLength(13)
    expect(tabs.slice(0, 3).map((t) => t.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false'])
    expect(screen.getByRole('tab', { name: 'KiCad' })).toBeInTheDocument()
    expect(screen.getByRole('tabpanel')).toHaveTextContent('3D CAD Fundamentals')
    expect(screen.getByRole('link', { name: 'Start the 3D CAD course' })).toHaveAttribute('href', '/learn/cad-orientation')
    tabs[0].focus()
    await userEvent.keyboard('{ArrowDown}')
    expect(screen.getByRole('tab', { name: 'Digital logic' })).toHaveAttribute('aria-selected', 'true')
    await userEvent.keyboard('{ArrowDown}')
    expect(screen.getByRole('tab', { name: 'GitHub' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: 'GitHub' })).toHaveFocus()
    expect(screen.getByRole('tabpanel')).toHaveTextContent('GitHub Essentials')
    expect(screen.getByRole('link', { name: 'Start the GitHub course' })).toHaveAttribute('href', '/learn/github-explore-repo')
    await userEvent.keyboard('{End}')
    expect(screen.getByRole('tab', { name: 'Blender' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('img', { name: /Blender lesson/ })).toBeInTheDocument()
    expect(screen.queryByText('Next up:')).toBeNull()
  })
})
