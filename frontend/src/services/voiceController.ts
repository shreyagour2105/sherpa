import { synthesizeSpeech } from './apiClient'

export interface SpeechHandle {
  stop: () => void
  done: Promise<'live' | 'fallback' | 'stopped'>
}

/**
 * Speaks text using ElevenLabs TTS from the backend when available, falling
 * back to browser speechSynthesis (if enabled & supported) or immediate
 * completion. Always supports interruption via `stop()`.
 */
export function speakNarration(
  text: string,
  options: {
    enabled: boolean
    onLevel?: (level: number) => void
  },
): SpeechHandle {
  const controller = new AbortController()
  let audioEl: HTMLAudioElement | null = null
  let objectUrl: string | null = null
  let levelTimer: number | null = null
  let stopped = false

  const cleanup = () => {
    if (levelTimer !== null) {
      window.clearInterval(levelTimer)
      levelTimer = null
    }
    options.onLevel?.(0)
    if (audioEl) {
      audioEl.pause()
      audioEl.src = ''
      audioEl = null
    }
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl)
      objectUrl = null
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }
  }

  const stop = () => {
    stopped = true
    controller.abort()
    cleanup()
  }

  const done = (async (): Promise<'live' | 'fallback' | 'stopped'> => {
    if (!options.enabled || !text.trim()) return 'stopped'

    // Subtle simulated waveform pulse while speaking
    const startPulse = () => {
      let phase = 0
      levelTimer = window.setInterval(() => {
        phase += 0.45
        const level = 0.35 + 0.5 * Math.abs(Math.sin(phase))
        options.onLevel?.(level)
      }, 90)
    }

    try {
      const blob = await synthesizeSpeech(text, controller.signal)
      if (stopped) return 'stopped'

      if (blob) {
        objectUrl = URL.createObjectURL(blob)
        audioEl = new Audio(objectUrl)
        startPulse()
        await new Promise<void>((resolve) => {
          if (!audioEl) return resolve()
          audioEl.onended = () => resolve()
          audioEl.onerror = () => resolve()
          void audioEl.play().catch(() => resolve())
        })
        cleanup()
        return stopped ? 'stopped' : 'live'
      }

      // Fallback: browser Web Speech API if available
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        await new Promise<void>((resolve) => {
          const utterance = new SpeechSynthesisUtterance(text)
          utterance.rate = 1.02
          utterance.onstart = () => startPulse()
          utterance.onend = () => resolve()
          utterance.onerror = () => resolve()
          window.speechSynthesis.cancel()
          window.speechSynthesis.speak(utterance)
          // Safety timeout in case headless browser never fires onend
          window.setTimeout(resolve, Math.min(12_000, Math.max(2500, text.length * 65)))
        })
        cleanup()
        return stopped ? 'stopped' : 'fallback'
      }

      return 'fallback'
    } catch {
      cleanup()
      return 'stopped'
    }
  })()

  return { stop, done }
}

export interface MicRecorder {
  stop: () => Promise<Blob | null>
  cancel: () => void
}

export async function startMicrophoneCapture(): Promise<MicRecorder> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    throw new Error('Microphone recording is not supported in this browser.')
  }
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  const recorder = new MediaRecorder(stream)
  const chunks: BlobPart[] = []
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data)
  }
  recorder.start()

  const release = () => {
    for (const track of stream.getTracks()) track.stop()
  }

  return {
    stop: () =>
      new Promise<Blob | null>((resolve) => {
        recorder.onstop = () => {
          release()
          resolve(chunks.length > 0 ? new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }) : null)
        }
        if (recorder.state !== 'inactive') recorder.stop()
        else {
          release()
          resolve(null)
        }
      }),
    cancel: () => {
      if (recorder.state !== 'inactive') recorder.stop()
      release()
    },
  }
}
