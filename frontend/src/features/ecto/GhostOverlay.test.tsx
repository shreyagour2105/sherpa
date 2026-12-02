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

describe('GhostOverlay reveal areas', () => {
  it('keeps areas marked data-sherpa-reveal undimmed while a control is spotlit', async () => {
    mountTarget('cad.toolbar.sketch')
    const caption = document.createElement('section')
    caption.setAttribute('data-sherpa-reveal', 'narration')
    caption.getBoundingClientRect = () => ({ left: 240, top: 800, width: 1200, height: 100, right: 1440, bottom: 900, x: 240, y: 800, toJSON: () => ({}) })
    document.body.appendChild(caption)
    render(<GhostOverlay targetId="cad.toolbar.sketch" action={null} />)
    const hole = await screen.findByTestId('ghost-reveal')
    expect(hole).toHaveAttribute('y', '800')
    expect(hole).toHaveAttribute('height', '100')
  })

  it('automatically dismisses spotlight and cursor after its timeout', async () => {
    mountTarget('cad.toolbar.sketch')
    render(<GhostOverlay targetId="cad.toolbar.sketch" action={null} dismissMs={60} />)
    expect(await screen.findByTestId('ghost-spotlight')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByTestId('ghost-spotlight')).toBeNull(), { timeout: 1000 })
    expect(screen.queryByTestId('ghost-cursor')).toBeNull()
  })

  it('dismisses immediately when the learner interacts and re-shows when target updates', async () => {
    const sketchBtn = mountTarget('cad.toolbar.sketch')
    mountTarget('cad.toolbar.extrude')
    const { rerender } = render(<GhostOverlay targetId="cad.toolbar.sketch" action={null} dismissMs={5000} />)
    expect(await screen.findByTestId('ghost-spotlight')).toBeInTheDocument()

    await new Promise((r) => setTimeout(r, 90))
    sketchBtn.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    await waitFor(() => expect(screen.queryByTestId('ghost-spotlight')).toBeNull())

    rerender(<GhostOverlay targetId="cad.toolbar.extrude" action={null} dismissMs={5000} />)
    expect(await screen.findByTestId('ghost-spotlight')).toBeInTheDocument()
  })
})
