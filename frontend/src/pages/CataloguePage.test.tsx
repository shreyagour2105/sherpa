import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { CataloguePage } from './CataloguePage'

afterEach(cleanup)

const list = () => screen.getByRole('list', { name: 'Course list' })

describe('CataloguePage', () => {
  it('shows 13 courses that open a course overview, never a lesson directly', () => {
    render(<CataloguePage />, { wrapper: MemoryRouter })
    expect(within(list()).getAllByRole('article')).toHaveLength(13)
    expect(within(list()).queryAllByRole('link').filter((a) => a.getAttribute('href')?.startsWith('/learn/'))).toHaveLength(0)
    expect(within(list()).getAllByText(/^(View|Open) course →$/)).toHaveLength(13)
    expect(within(list()).getByRole('link', { name: '3D CAD Fundamentals' })).toHaveAttribute('href', '/courses/cad-fundamentals')
    expect(within(list()).getByRole('link', { name: 'Blender' })).toHaveAttribute('href', '/courses/blender')
  })

  it('searches course text and shows an empty state', async () => {
    render(<CataloguePage />, { wrapper: MemoryRouter })
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search courses' }), 'compiler')
    expect(within(list()).getAllByRole('article')).toHaveLength(1)
    expect(within(list()).getByText('C Programming')).toBeInTheDocument()
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search courses' }), 'zzz')
    expect(screen.getByText('No courses match those filters.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Clear search and filters' }))
    expect(within(list()).getAllByRole('article')).toHaveLength(13)
  })

  it('filters by category and availability', async () => {
    render(<CataloguePage />, { wrapper: MemoryRouter })
    await userEvent.click(screen.getByRole('button', { name: 'Electronics' }))
    expect(within(list()).getAllByRole('article')).toHaveLength(3)
    await userEvent.click(screen.getByRole('button', { name: 'All categories' }))
    await userEvent.click(screen.getByRole('button', { name: /^Interactive/ }))
    expect(within(list()).getAllByRole('article')).toHaveLength(13)
    expect(screen.getByRole('button', { name: /^Interactive/ })).toHaveAttribute('aria-pressed', 'true')
  })
})
