import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { GhostOverlay } from './GhostOverlay'
import { findTargetElement } from './useTargetRect'

function mountTarget(id: string) {
  const el = document.createElement('button')
  el.setAttribute('data-sherpa-target', id)
  el.getBoundingClientRect = () => ({ left: 100, top: 50, width: 80, height: 30, right: 180, bottom: 80, x: 100, y: 50, toJSON: () => ({}) })
  document.body.appendChild(el)
  return el
}

afterEach(() => {
  cleanup()
  document.body.innerHTML = ''
  vi.restoreAllMocks()
})

describe('GhostOverlay', () => {
  it('spotlights and demonstrates on a target that exists', async () => {
    const target = mountTarget('cad.toolbar.sketch')
    let clicks = 0
    target.addEventListener('click', () => clicks++)
    render(<GhostOverlay targetId="cad.toolbar.sketch" action={{ type: 'click', target: 'cad.toolbar.sketch' }} />)

    expect(await screen.findByTestId('ghost-cursor')).toHaveAttribute('data-ghost-action', 'click')
    expect(screen.getByTestId('ghost-spotlight')).toBeInTheDocument()
    const overlay = screen.getByTestId('ghost-overlay')
    expect(overlay).toHaveAttribute('aria-hidden', 'true')
    expect(overlay.className).toContain('pointer-events-none')
    // The ghost is visual only: it never performs the learner's action.
    expect(clicks).toBe(0)
  })

  it('renders nothing when the target is not in the DOM', () => {
    render(<GhostOverlay targetId="cad.toolbar.extrude" action={{ type: 'click', target: 'cad.toolbar.extrude' }} />)
    expect(screen.queryByTestId('ghost-cursor')).toBeNull()
    expect(screen.queryByTestId('ghost-spotlight')).toBeNull()
  })

  it('refuses target ids outside the shared contract', () => {
    mountTarget('cad.toolbar.sketch')
    expect(findTargetElement('cad.toolbar.sketch')).not.toBeNull()
    expect(findTargetElement('"] , body, [x="')).toBeNull()
  })
})

describe('GhostOverlay when the step ends', () => {
  it('removes the spotlight once the target is cleared', async () => {
    mountTarget('cad.toolbar.sketch')
    const { rerender } = render(<GhostOverlay targetId="cad.toolbar.sketch" action={null} />)
    expect(await screen.findByTestId('ghost-spotlight')).toBeInTheDocument()
    rerender(<GhostOverlay targetId={null} action={null} />)
    await waitFor(() => expect(screen.queryByTestId('ghost-spotlight')).toBeNull())
    expect(screen.queryByTestId('ghost-cursor')).toBeNull()
  })
})
