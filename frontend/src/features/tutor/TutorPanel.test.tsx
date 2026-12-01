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
    const askCall = fetchMock.mock.calls.find((c) => String(c[0]).endsWith('/tutor/ask')) as unknown as [string, RequestInit]
    const body = JSON.parse(askCall[1].body as string)
    expect(body.context.stepId).toBe('draw-rectangle')
    expect(body.question).toBe('Why is my action incorrect?')
    await waitFor(() => expect(screen.getByText(/Spoken answer unavailable/)).toBeInTheDocument())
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

  it('sends recent conversation, explains a fallback, and retries the same question live', async () => {
    const asks: { question: string; history?: { role: string; text: string }[] }[] = []
    const replies = [
      json({ answer: 'XOR outputs 1 when the inputs differ.', source: 'live' }),
      json({
        answer: 'I don’t have a reviewed offline answer to that question, and I won’t guess.',
        source: 'fallback',
        notice: { category: 'provider_unavailable', message: 'The AI service is temporarily unavailable.', retryable: true, offlineAnswerAvailable: false, retryAfterSeconds: 5 },
      }),
      json({ answer: 'OR is also 1 when both inputs are 1; XOR is not.', source: 'live' }),
    ]
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (!url.endsWith('/tutor/ask')) return json({}, 500)
        asks.push(JSON.parse(String(init!.body)))
        return replies.shift()!
      }),
    )
    render(<TutorPanel getContext={() => context} context={context} />)
    await userEvent.click(screen.getByRole('button', { name: 'Ask Ecto' }))
    await userEvent.click(screen.getByRole('checkbox', { name: 'Speak answers' }))
    const box = screen.getByRole('textbox', { name: 'Type a question for Ecto' })
    await userEvent.type(box, 'What does XOR do?{Enter}')
    expect(await screen.findByText('XOR outputs 1 when the inputs differ.')).toBeInTheDocument()
    expect(screen.getByText('Online AI')).toBeInTheDocument()

    await userEvent.type(box, 'How is that different from OR?{Enter}')
    expect(await screen.findByText(/The AI service is temporarily unavailable\. Try again in about 5 s\./)).toBeInTheDocument()
    expect(screen.getByText('Reviewed offline guidance')).toBeInTheDocument()
    expect(asks[1]!.history).toEqual([
      { role: 'learner', text: 'What does XOR do?' },
      { role: 'ecto', text: 'XOR outputs 1 when the inputs differ.' },
    ])

    await userEvent.click(screen.getByRole('button', { name: 'Try live AI again' }))
    expect(await screen.findByText('OR is also 1 when both inputs are 1; XOR is not.')).toBeInTheDocument()
    expect(asks[2]!.question).toBe('How is that different from OR?')
    expect(screen.getAllByText('How is that different from OR?')).toHaveLength(1) // no duplicate question bubble
    expect(screen.getByText('Online AI')).toBeInTheDocument()
  })

  it('asks for detailed answers when the learner chooses them', async () => {
    const fetchMock = vi.fn(async (url: string) => (url.endsWith('/tutor/ask') ? json({ answer: 'Long answer.', source: 'live' }) : json({}, 500)))
    vi.stubGlobal('fetch', fetchMock)
    render(<TutorPanel getContext={() => context} context={context} />)
    await userEvent.click(screen.getByRole('button', { name: 'Ask Ecto' }))
    await userEvent.click(screen.getByRole('checkbox', { name: 'Speak answers' }))
    await userEvent.click(screen.getByRole('checkbox', { name: 'Detailed answers' }))
    await userEvent.type(screen.getByRole('textbox', { name: 'Type a question for Ecto' }), 'Explain extrusion{Enter}')
    await screen.findByText('Long answer.')
    const call = fetchMock.mock.calls.find((c) => String(c[0]).endsWith('/tutor/ask')) as unknown as [string, RequestInit]
    expect(JSON.parse(String(call[1].body)).detail).toBe('detailed')
  })
})
