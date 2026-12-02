import type { TutorContext } from '@sherpa/shared'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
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
  stepTitle: 'Draw a 60 x 40 mm rectangle',
  stepNarration: 'Draw it.',
  stepHint: 'Use Rectangle.',
  commonMistake: 'Forgetting dimensions.',
  lessonStatus: 'in_progress',
  simulatorState: { mode: 'sketch' },
  lastAction: null,
  lastValidationFailure: null,
  incorrectAttempts: 0,
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('Voice lifecycle and media events', () => {
  it('never displays Speaking before the media playing event fires, and returns to idle on ended', async () => {
    const audioInstances: HTMLMediaElement[] = []
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {})
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (this: HTMLMediaElement) {
      audioInstances.push(this)
      return Promise.resolve()
    })
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-audio')
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})

    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith('/api/health')) {
        return new Response(
          JSON.stringify({
            status: 'ok',
            service: 'sherpa-api',
            version: '0.1.0',
            time: new Date().toISOString(),
            integrations: { bedrock: 'not_configured', elevenlabs: 'configured' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      if (url.endsWith('/api/tutor/ask')) {
        return new Response(JSON.stringify({ answer: '2+3 equals 5.', source: 'fallback', origin: 'offline_reviewed' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }
      if (url.endsWith('/api/voice/tts')) {
        return new Response('mp3', {
          status: 200,
          headers: { 'Content-Type': 'audio/mpeg', 'X-Sherpa-Source': 'live' },
        })
      }
      return new Response('{}', { status: 404 })
    })
    vi.stubGlobal('fetch', fetchMock)

    render(<TutorPanel getContext={() => context} context={context} />)
    await userEvent.click(screen.getByRole('button', { name: 'Ask Ecto' }))
    await userEvent.type(screen.getByRole('textbox', { name: 'Type a question for Ecto' }), 'What is 2+3?{Enter}')

    expect(await screen.findByText('2+3 equals 5.')).toBeInTheDocument()
    await waitFor(() => expect(audioInstances).toHaveLength(1))
    // Before 'playing' event fires, status must be Buffering audio…, NOT Speaking
    await waitFor(() => expect(screen.getByRole('status', { name: 'Tutor status' })).toHaveTextContent('Buffering audio…'))
    expect(screen.getByRole('status', { name: 'Tutor status' })).not.toHaveTextContent('Ecto is answering aloud')

    // Now fire browser media 'playing' event
    act(() => {
      audioInstances[0]!.dispatchEvent(new Event('playing'))
    })
    await waitFor(() => expect(screen.getByRole('status', { name: 'Tutor status' })).toHaveTextContent('Ecto is answering aloud'))

    // Now fire browser media 'ended' event
    act(() => {
      audioInstances[0]!.dispatchEvent(new Event('ended'))
    })
    await waitFor(() => expect(screen.getByRole('status', { name: 'Tutor status' })).toHaveTextContent(''))
  })

  it('handles microphone permission denial gracefully without breaking text tutoring', async () => {
    vi.stubGlobal(
      'MediaRecorder',
      Object.assign(vi.fn(), { isTypeSupported: vi.fn(() => true) }),
    )
    vi.stubGlobal('navigator', {
      ...navigator,
      mediaDevices: {
        getUserMedia: vi.fn(async () => {
          throw new DOMException('Permission denied', 'NotAllowedError')
        }),
      },
    })
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(JSON.stringify({ answer: '2+3 equals 5.', source: 'fallback' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    )

    render(<TutorPanel getContext={() => context} context={context} />)
    await userEvent.click(screen.getByRole('button', { name: 'Ask Ecto' }))
    await userEvent.click(screen.getByRole('button', { name: /Voice/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/Microphone access is blocked/i)

    // Text tutoring still works after mic denial
    await userEvent.type(screen.getByRole('textbox', { name: 'Type a question for Ecto' }), 'What is 2+3?{Enter}')
    expect(await screen.findByText('2+3 equals 5.')).toBeInTheDocument()
  })

  it('releases MediaStream tracks when recording is cancelled', async () => {
    const trackStop = vi.fn()
    const mockStream = { getTracks: () => [{ stop: trackStop }] }
    const startMock = vi.fn()
    const stopMock = vi.fn(function (this: { state: string; onstop?: () => void }) {
      this.state = 'inactive'
      this.onstop?.()
    })
    class MockRecorder {
      state = 'recording'
      mimeType = 'audio/webm'
      ondataavailable: ((e: { data: Blob }) => void) | null = null
      onstop: (() => void) | null = null
      start = startMock
      stop = stopMock
      static isTypeSupported = () => true
    }
    vi.stubGlobal('MediaRecorder', MockRecorder)
    vi.stubGlobal('navigator', {
      ...navigator,
      mediaDevices: {
        getUserMedia: vi.fn(async () => mockStream),
      },
    })

    render(<TutorPanel getContext={() => context} context={context} />)
    await userEvent.click(screen.getByRole('button', { name: 'Ask Ecto' }))
    await userEvent.click(screen.getByRole('button', { name: /Voice/i }))

    expect(await screen.findByRole('button', { name: 'Cancel' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(trackStop).toHaveBeenCalled()
    await waitFor(() => expect(screen.getByRole('status', { name: 'Tutor status' })).toHaveTextContent(''))
  })
})
