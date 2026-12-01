import type { ResponseSource, TutorContext } from '@sherpa/shared'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiClientError, askTutor, synthesizeSpeech, transcribe } from '../../services/api'
import { liveVoiceConfigured } from '../../services/health'
import { useAudioPlayer } from '../ecto/useAudioPlayer'

export type TutorPhase = 'idle' | 'recording' | 'transcribing' | 'thinking' | 'speaking' | 'error'

export interface TutorMessage {
  id: number
  role: 'learner' | 'ecto'
  text: string
  source?: ResponseSource
  viaVoice?: boolean
  /** Set on Ecto messages whose spoken version failed. */
  audioUnavailable?: boolean
}

export interface TutorError {
  message: string
  retry: (() => void) | null
}

const MAX_RECORDING_MS = 30_000

function micErrorMessage(error: unknown): string {
  const name = error instanceof DOMException ? error.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'Microphone access is blocked. Allow it in your browser’s site settings, or type your question instead.'
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError') {
    return 'No microphone was found. You can type your question instead.'
  }
  return 'The microphone could not be started. You can type your question instead.'
}

function pickMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined
  return ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'].find((t) => MediaRecorder.isTypeSupported(t))
}

export function voiceInputSupported(): boolean {
  return typeof window !== 'undefined' && typeof MediaRecorder !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia)
}

interface UseTutorOptions {
  /** Reads the learner's live context at the moment of asking. */
  getContext: () => TutorContext
  /** Speak answers aloud (learner preference). */
  speakAnswers: boolean
  onRecordingStart?: () => void
  onSessionIdle?: () => void
}

export function useTutor({ getContext, speakAnswers, onRecordingStart, onSessionIdle }: UseTutorOptions) {
  const player = useAudioPlayer()
  const [phase, setPhase] = useState<TutorPhase>('idle')
  const [messages, setMessages] = useState<TutorMessage[]>([])
  const [error, setError] = useState<TutorError | null>(null)
  const nextId = useRef(1)
  const abortRef = useRef<AbortController | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const stopTimerRef = useRef<number | null>(null)
  const lastAnswerRef = useRef<string | null>(null)
  const messagesRef = useRef<TutorMessage[]>([])
  const ttsCacheRef = useRef<Map<string, Blob>>(new Map())
  const askRef = useRef<(q: string, viaVoice?: boolean) => Promise<void>>(async () => undefined)

  useEffect(() => {
    messagesRef.current = messages
  }, [messages])

  const push = useCallback((message: Omit<TutorMessage, 'id'>) => {
    const id = nextId.current++
    setMessages((prev) => [...prev.slice(-19), { ...message, id }])
    return id
  }, [])

  const finish = useCallback(() => {
    setPhase('idle')
    onSessionIdle?.()
  }, [onSessionIdle])

  const speak = useCallback(
    async (text: string, messageId: number, signal: AbortSignal) => {
      setPhase('speaking')
      try {
        let blob = ttsCacheRef.current.get(text)
        if (!blob) {
          if (!(await liveVoiceConfigured())) throw new Error('Voice service not configured')
          const audio = await synthesizeSpeech(text, signal)
          blob = audio.blob
          if (ttsCacheRef.current.size >= 10) {
            const firstKey = ttsCacheRef.current.keys().next().value
            if (firstKey !== undefined) ttsCacheRef.current.delete(firstKey)
          }
          ttsCacheRef.current.set(text, blob)
        }
        await player.play(blob)
      } catch (err) {
        if (signal.aborted) return
        setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, audioUnavailable: true } : m)))
        void err
      }
    },
    [player],
  )

  const ask = useCallback(
    async (question: string, viaVoice = false) => {
      const text = question.trim()
      if (!text) return
      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller
      player.stop()
      setError(null)
      const history = messagesRef.current.slice(-6).map((m) => ({ role: m.role, text: m.text.slice(0, 600) }))
      push({ role: 'learner', text, viaVoice })
      setPhase('thinking')
      try {
        const answer = await askTutor(text, getContext(), controller.signal, history)
        if (controller.signal.aborted) return
        lastAnswerRef.current = answer.answer
        const id = push({ role: 'ecto', text: answer.answer, source: answer.source })
        if (speakAnswers) await speak(answer.answer, id, controller.signal)
        if (!controller.signal.aborted) finish()
      } catch (err) {
        if (controller.signal.aborted) return
        const message =
          err instanceof ApiClientError
            ? err.code === 'VALIDATION_FAILED' && err.details?.[0]
              ? `Ecto could not process that request (${err.details[0].path}: ${err.details[0].message}).`
              : err.message
            : 'Something went wrong while asking Ecto.'
        const retryable = !(err instanceof ApiClientError) || err.retryable
        setError({ message, retry: retryable ? () => void askRef.current(text, viaVoice) : null })
        setPhase('error')
      }
    },
    [finish, getContext, player, push, speak, speakAnswers],
  )

  useEffect(() => {
    askRef.current = ask
  }, [ask])

  const cleanupStream = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    if (stopTimerRef.current !== null) window.clearTimeout(stopTimerRef.current)
    stopTimerRef.current = null
  }

  const startRecording = useCallback(async () => {
    if (!voiceInputSupported()) {
      setError({ message: 'Voice questions are not supported in this browser. Type your question instead.', retry: null })
      setPhase('error')
      return
    }
    abortRef.current?.abort()
    player.stop()
    setError(null)
    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch (err) {
      setError({ message: micErrorMessage(err), retry: null })
      setPhase('error')
      return
    }
    streamRef.current = stream
    const mimeType = pickMimeType()
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
    const chunks: Blob[] = []
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data)
    }
    recorder.onstop = async () => {
      cleanupStream()
      const blob = new Blob(chunks, { type: recorder.mimeType || mimeType || 'audio/webm' })
      if (recorderRef.current !== recorder) return // cancelled
      recorderRef.current = null
      if (blob.size < 1200) {
        setError({ message: 'That recording was too short. Hold the mic a little longer, or type instead.', retry: null })
        setPhase('error')
        return
      }
      const controller = new AbortController()
      abortRef.current = controller
      setPhase('transcribing')
      try {
        const { transcript } = await transcribe(blob, controller.signal)
        if (controller.signal.aborted) return
        if (!transcript.trim()) {
          setError({ message: 'I didn’t catch that. Try again, or type your question.', retry: null })
          setPhase('error')
          return
        }
        await ask(transcript, true)
      } catch (err) {
        if (controller.signal.aborted) return
        setError({
          message: err instanceof ApiClientError ? err.message : 'Transcription failed.',
          retry: null,
        })
        setPhase('error')
      }
    }
    recorderRef.current = recorder
    recorder.start()
    onRecordingStart?.()
    setPhase('recording')
    stopTimerRef.current = window.setTimeout(() => {
      if (recorder.state === 'recording') recorder.stop()
    }, MAX_RECORDING_MS)
  }, [ask, onRecordingStart, player])

  const stopRecording = useCallback(() => {
    const recorder = recorderRef.current
    if (recorder && recorder.state === 'recording') recorder.stop()
  }, [])

  /** Cancels whatever is in flight and returns to idle without losing the conversation. */
  const cancel = useCallback(() => {
    abortRef.current?.abort()
    const recorder = recorderRef.current
    recorderRef.current = null
    if (recorder && recorder.state === 'recording') recorder.stop()
    cleanupStream()
    player.stop()
    setError(null)
    finish()
  }, [finish, player])

  const replayAnswer = useCallback(async () => {
    const text = lastAnswerRef.current
    if (!text) return
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    const id = messages.findLast((m) => m.role === 'ecto')?.id ?? -1
    await speak(text, id, controller.signal)
    if (!controller.signal.aborted) finish()
  }, [finish, messages, speak])

  const stopAudio = useCallback(() => {
    abortRef.current?.abort()
    player.stop()
    finish()
  }, [finish, player])

  useEffect(
    () => () => {
      abortRef.current?.abort()
      streamRef.current?.getTracks().forEach((t) => t.stop())
    },
    [],
  )

  return {
    phase,
    messages,
    error,
    level: player.level,
    hasAnswer: messages.some((m) => m.role === 'ecto'),
    ask,
    startRecording,
    stopRecording,
    cancel,
    replayAnswer,
    stopAudio,
  }
}
