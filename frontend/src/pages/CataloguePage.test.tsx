import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { CataloguePage } from './CataloguePage'

afterEach(cleanup)

const list = () => screen.getByRole('list', { name: 'Course list' })

describe('CataloguePage', () => {
  it('shows 12 courses and start links only for interactive courses (CAD, GitHub in this experiment)', () => {
    render(<CataloguePage />, { wrapper: MemoryRouter })
    expect(within(list()).getAllByRole('listitem')).toHaveLength(12)
    const start = within(list()).getAllByRole('link', { name: 'Start learning' })
    expect(start.map((a) => a.getAttribute('href'))).toEqual(['/learn/cad-orientation', '/learn/github-repo-tour'])
    expect(within(list()).getByRole('link', { name: 'Blender' })).toHaveAttribute('href', '/courses/blender')
  })

  it('searches course text and shows an empty state', async () => {
    render(<CataloguePage />, { wrapper: MemoryRouter })
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search courses' }), 'pointers')
    expect(within(list()).getAllByRole('listitem')).toHaveLength(1)
    expect(within(list()).getByText('C Programming')).toBeInTheDocument()
    await userEvent.type(screen.getByRole('searchbox'), 'zzz')
    expect(screen.getByText('No courses match those filters.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Clear search and filters' }))
    expect(within(list()).getAllByRole('listitem')).toHaveLength(12)
  })

  it('filters by category and availability', async () => {
    render(<CataloguePage />, { wrapper: MemoryRouter })
    await userEvent.click(screen.getByRole('button', { name: 'Electronics' }))
    expect(within(list()).getAllByRole('listitem')).toHaveLength(2)
    await userEvent.click(screen.getByRole('button', { name: 'All categories' }))
    await userEvent.click(screen.getByRole('button', { name: /^Interactive/ }))
    expect(within(list()).getAllByRole('listitem')).toHaveLength(2)
    expect(screen.getByRole('button', { name: /^Interactive/ })).toHaveAttribute('aria-pressed', 'true')
  })
})
