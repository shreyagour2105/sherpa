import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { CataloguePage } from './CataloguePage'

afterEach(cleanup)

describe('CataloguePage', () => {
  it('shows all 12 courses and only one playable link', () => {
    render(<CataloguePage />, { wrapper: MemoryRouter })
    const list = screen.getByRole('list', { name: 'Course list' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(12)
    expect(within(list).getAllByRole('link')).toHaveLength(1)
    expect(within(list).getByRole('link', { name: 'Start lesson' })).toHaveAttribute('href', '/lessons/cad-sketch-extrude')
  })

  it('filters by availability', async () => {
    render(<CataloguePage />, { wrapper: MemoryRouter })
    await userEvent.click(screen.getByRole('button', { name: /Available now/ }))
    const list = screen.getByRole('list', { name: 'Course list' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(1)
    expect(screen.getByRole('button', { name: /Available now/ })).toHaveAttribute('aria-pressed', 'true')
  })
})
