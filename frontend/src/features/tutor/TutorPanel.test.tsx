import type { TutorContext } from '@sherpa/shared'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TutorPanel } from './TutorPanel'

const context: TutorContext = {
  lessonId: 'cad-sketch-extrude',
  lessonTitle: 'Sketch a rectangle and extrude a block',
  simulator: 'onshape-sim',
  stepId: 'draw-rectangle',
  stepIndex: 1,
  stepCount: 3,
  stepTitle: 'Draw a 60 × 40 mm rectangle',
  stepNarration: 'Draw it.',
  stepHint: 'Use Rectangle.',
  commonMistake: 'Forgetting dimensions.',
  lessonStatus: 'in_progress',
  simulatorState: { mode: 'sketch' },
  lastAction: null,
  lastValidationFailure: 'Rectangle is not 60 mm wide',
  incorrectAttempts: 1,
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

describe('TutorPanel', () => {
  it('sends the live lesson context and labels offline answers', async () => {
    const fetchMock = vi.fn(async (url: string) =>
      url.endsWith('/tutor/ask') ? json({ answer: 'Dimensions make the sketch exact.', source: 'fallback' }) : json({}, 500),
    )
    vi.stubGlobal('fetch', fetchMock)
    render(<TutorPanel getContext={() => context} context={context} />)
    await userEvent.click(screen.getByRole('button', { name: 'Ask Ecto' }))
    // contextual suggestion from the last mistake and the step
    await userEvent.click(screen.getByRole('button', { name: 'Why is my action incorrect?' }))
    expect(await screen.findByText('Dimensions make the sketch exact.')).toBeInTheDocument()
    expect(screen.getByText('Offline reviewed answer')).toBeInTheDocument()
    const body = JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string)
    expect(body.context.stepId).toBe('draw-rectangle')
    expect(body.question).toBe('Why is my action incorrect?')
    await waitFor(() => expect(screen.getByText('Spoken answer unavailable')).toBeInTheDocument())
  })

  it('answers from reviewed offline content when the server is unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))))
    render(<TutorPanel getContext={() => context} context={context} />)
    await userEvent.click(screen.getByRole('button', { name: 'Ask Ecto' }))
    await userEvent.type(screen.getByRole('textbox', { name: 'Type a question for Ecto' }), 'Why do I need to dimension?{Enter}')
    expect(await screen.findByText(/Dimensions turn a rough drawing into an exact one/)).toBeInTheDocument()
    expect(screen.getByText('Offline reviewed answer')).toBeInTheDocument()
  })

  it('shows a clear error with retry when the server refuses the request', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json({ error: { code: 'RATE_LIMITED', message: 'Too many questions. Wait a moment.', retryable: true } }, 429)),
    )
    render(<TutorPanel getContext={() => context} context={context} />)
    await userEvent.click(screen.getByRole('button', { name: 'Ask Ecto' }))
    await userEvent.type(screen.getByRole('textbox', { name: 'Type a question for Ecto' }), 'Why dimension?{Enter}')
    expect(await screen.findByRole('alert')).toHaveTextContent('Too many questions. Wait a moment.')
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument()
  })
})
