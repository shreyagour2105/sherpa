import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { CataloguePage } from './CataloguePage'

afterEach(cleanup)

const list = () => screen.getByRole('list', { name: 'Course list' })

describe('CataloguePage', () => {
  it('shows 13 courses and three start links (CAD, Digital Electronics and Arduino)', () => {
    render(<CataloguePage />, { wrapper: MemoryRouter })
    expect(within(list()).getAllByRole('listitem')).toHaveLength(13)
    const start = within(list()).getAllByRole('link', { name: 'Start learning' })
    expect(start).toHaveLength(3)
    expect(start[0]).toHaveAttribute('href', '/learn/cad-orientation')
    expect(start[1]).toHaveAttribute('href', '/learn/de-and-gate')
    expect(start[2]).toHaveAttribute('href', '/learn/arduino-blink')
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
    expect(within(list()).getAllByRole('listitem')).toHaveLength(13)
  })

  it('filters by category and availability', async () => {
    render(<CataloguePage />, { wrapper: MemoryRouter })
    await userEvent.click(screen.getByRole('button', { name: 'Electronics' }))
    expect(within(list()).getAllByRole('listitem')).toHaveLength(3)
    await userEvent.click(screen.getByRole('button', { name: 'All categories' }))
    await userEvent.click(screen.getByRole('button', { name: /^In development/ }))
    expect(within(list()).getAllByRole('listitem')).toHaveLength(1)
    expect(screen.getByRole('button', { name: /^In development/ })).toHaveAttribute('aria-pressed', 'true')
  })
})
