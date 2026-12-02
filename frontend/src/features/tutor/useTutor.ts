import { normalizeForSpeech, type AiNotice, type ResponseSource, type TutorAnswerOrigin, type TutorContext, type TutorTurn } from '@sherpa/shared'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiClientError, askTutor, synthesizeSpeech, transcribe } from '../../services/api'
import { liveVoiceConfigured, serverHealth } from '../../services/health'
import { useAudioPlayer } from '../ecto/useAudioPlayer'

export type TutorPhase =
  | 'idle'
  | 'recording'
  | 'transcribing'
  | 'thinking'
  | 'generating_speech'
  | 'buffering'
  | 'speaking'
  | 'error'

export interface TutorMessage {
  id: number
  role: 'learner' | 'ecto'
  text: string
  source?: ResponseSource
  origin?: TutorAnswerOrigin
  viaVoice?: boolean
  /** Set on Ecto messages whose spoken version failed. */
  audioUnavailable?: boolean
  audioNotice?: string
  /** Why live AI wasn't used, for fallback answers. */
  notice?: AiNotice
  /** The question this Ecto message answers, so a fallback can be retried live. */
  question?: string
}

/**
 * What the learner sees about Ecto's connection: live AI, retrying, reviewed offline guidance only,
 * or unknown before the first answer. Voice status is tracked separately.
 */
export type AiConnection = 'unknown' | 'online' | 'reconnecting' | 'offline'

export interface TutorError {
  message: string
  retry: (() => void) | null
}

const MAX_RECORDING_MS = 30_000

function micErrorMessage(error: unknown): string {
  const name = error instanceof DOMException ? error.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    const os = typeof navigator !== 'undefined' ? navigator.userAgent : ''
    const system = /Mac/i.test(os)
      ? ' On a Mac, also check System Settings → Privacy & Security → Microphone for your browser.'
      : /Windows/i.test(os)
        ? ' On Windows, also check Settings → Privacy & security → Microphone.'
        : ''
    return `Microphone access is blocked. Click the lock or tune icon next to the address bar, allow the microphone for this site, then try again.${system} You can always type your question instead.`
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
  /** Ask for longer technical explanations instead of short spoken ones. */
  detailed?: boolean
  /** When true, voice transcripts are passed to onTranscriptReady for editing before sending. */
  reviewTranscript?: boolean
  onTranscriptReady?: (transcript: string) => void
  /** Current lesson ID so switching lessons stops playback cleanly. */
  lessonId?: string
  onRecordingStart?: () => void
  onSessionIdle?: () => void
}

/** Learner turns plus live Ecto answers: fallback texts would only confuse the model. */
export function historyFrom(messages: readonly TutorMessage[]): TutorTurn[] {
  return messages
    .filter((m) => m.role === 'learner' || m.source === 'live')
    .slice(-8)
    .map((m) => ({ role: m.role, text: m.text }))
}

export function browserSpeechAvailable(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined'
}

export function useTutor({
  getContext,
  speakAnswers,
  detailed = false,
  reviewTranscript = false,
  onTranscriptReady,
  lessonId,
  onRecordingStart,
  onSessionIdle,
}: UseTutorOptions) {
  const player = useAudioPlayer()
  const [phase, setPhase] = useState<TutorPhase>('idle')
  const [messages, setMessages] = useState<TutorMessage[]>([])
  const [error, setError] = useState<TutorError | null>(null)
  const [connection, setConnection] = useState<AiConnection>('unknown')
  const [voiceAvailable, setVoiceAvailable] = useState(true)
  const [pendingTranscript, setPendingTranscript] = useState<string | null>(null)
  const nextId = useRef(1)
  const abortRef = useRef<AbortController | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const stopTimerRef = useRef<number | null>(null)
  const lastAnswerRef = useRef<string | null>(null)
  const messagesRef = useRef<TutorMessage[]>([])
  const phaseRef = useRef<TutorPhase>('idle')
  const ttsCacheRef = useRef<Map<string, Blob>>(new Map())
  const askRef = useRef<(q: string, viaVoice?: boolean, isRetry?: boolean) => Promise<void>>(async () => undefined)
  const onTranscriptReadyRef = useRef(onTranscriptReady)
  const prevLessonIdRef = useRef<string | undefined>(lessonId)

  useEffect(() => {
    messagesRef.current = messages
  }, [messages])

  useEffect(() => {
    onTranscriptReadyRef.current = onTranscriptReady
  }, [onTranscriptReady])

  // Before the first answer, show what the server reports about its AI provider.
  useEffect(() => {
    let live = true
    void serverHealth().then((h) => {
      if (!live) return
      setVoiceAvailable(h?.integrations.elevenlabs === 'configured')
      if (!h) return setConnection((c) => (c === 'unknown' ? 'offline' : c))
      const st = h.ai?.status
      setConnection((c) => (c !== 'unknown' ? c : st === 'online' ? 'online' : st === 'degraded' ? 'reconnecting' : st ? 'offline' : 'unknown'))
    })
    return () => {
      live = false
    }
  }, [])

  const setPhaseSync = useCallback((next: TutorPhase) => {
    phaseRef.current = next
    setPhase(next)
  }, [])

  const push = useCallback((message: Omit<TutorMessage, 'id'>) => {
    const id = nextId.current++
    setMessages((prev) => [...prev.slice(-19), { ...message, id }])
    return id
  }, [])

  const finish = useCallback(() => {
    setPhaseSync('idle')
    onSessionIdle?.()
  }, [onSessionIdle, setPhaseSync])

  const speak = useCallback(
    async (text: string, messageId: number, signal: AbortSignal) => {
      // Never start TTS while recording so Ecto cannot record its own playback.
      if (phaseRef.current === 'recording' || signal.aborted) return
      const spokenText = normalizeForSpeech(text)
      if (!spokenText) return

      setPhaseSync('generating_speech')
      let blob = ttsCacheRef.current.get(spokenText)
      if (!blob) {
        try {
          if (!(await liveVoiceConfigured())) throw new Error('Voice service not configured')
          const audio = await synthesizeSpeech(spokenText, signal)
          blob = audio.blob
          if (ttsCacheRef.current.size >= 10) {
            const firstKey = ttsCacheRef.current.keys().next().value
            if (firstKey !== undefined) ttsCacheRef.current.delete(firstKey)
          }
          ttsCacheRef.current.set(spokenText, blob)
        } catch {
          if (signal.aborted) return
          setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, audioUnavailable: true } : m)))
          setVoiceAvailable(false)
          return
        }
      }

      if (signal.aborted) return
      setPhaseSync('buffering')
      try {
        await player.play(blob, {
          onBuffering: () => {
            if (!signal.aborted) setPhaseSync('buffering')
          },
          onPlaying: () => {
            if (!signal.aborted) setPhaseSync('speaking')
          },
        })
      } catch (err) {
        if (signal.aborted) return
        const notice =
          err instanceof Error && (err.name === 'PlaybackBlockedError' || err.message.includes('Autoplay blocked'))
            ? err.message
            : 'Browser blocked audio playback. Click Retry voice to listen.'
        // ElevenLabs generated the audio; only browser playback failed, so keep voiceAvailable true.
        setMessages((prev) =>
          prev.map((m) => (m.id === messageId ? { ...m, audioUnavailable: true, audioNotice: notice } : m)),
        )
      }
    },
    [player, setPhaseSync],
  )

  const ask = useCallback(
    async (question: string, viaVoice = false, isRetry = false) => {
      const text = question.trim()
      if (!text) return
      player.unlock()
      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller
      player.stop()
      setError(null)
      setPendingTranscript(null)
      const history = historyFrom(messagesRef.current)
      if (!isRetry) push({ role: 'learner', text, viaVoice })
      if (isRetry) setConnection('reconnecting')
      setPhaseSync('thinking')
      try {
        const answer = await askTutor(text, getContext(), controller.signal, { history, detail: detailed ? 'detailed' : 'brief' })
        if (controller.signal.aborted) return
        lastAnswerRef.current = answer.answer
        setConnection(answer.source === 'live' ? 'online' : 'offline')
        const id = push({
          role: 'ecto',
          text: answer.answer,
          source: answer.source,
          origin: answer.origin,
          notice: answer.notice,
          question: text,
        })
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
        setError({ message, retry: retryable ? () => void askRef.current(text, viaVoice, true) : null })
        setPhaseSync('error')
      }
    },
    [detailed, finish, getContext, player, push, setPhaseSync, speak, speakAnswers],
  )

  /** Re-asks the question behind a fallback answer, keeping the conversation intact. */
  const retryLive = useCallback((messageId: number) => {
    const m = messagesRef.current.find((x) => x.id === messageId)
    if (m?.question) void askRef.current(m.question, false, true)
  }, [])

  /** Reads an answer with the browser's built-in voice (no network, no paid request). */
  const speakWithBrowser = useCallback(
    (text: string) => {
      if (!browserSpeechAvailable()) return
      window.speechSynthesis.cancel()
      const u = new SpeechSynthesisUtterance(normalizeForSpeech(text) || text)
      u.rate = player.playbackRate
      u.volume = player.volume
      setPhaseSync('speaking')
      u.onend = () => finish()
      u.onerror = () => finish()
      window.speechSynthesis.speak(u)
    },
    [finish, player.playbackRate, player.volume, setPhaseSync],
  )

  /** Retries the ElevenLabs voice for one answer. */
  const retryVoice = useCallback(
    async (messageId: number) => {
      const m = messagesRef.current.find((x) => x.id === messageId)
      if (!m) return
      player.unlock()
      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller
      setVoiceAvailable(true)
      setMessages((prev) => prev.map((x) => (x.id === messageId ? { ...x, audioUnavailable: false, audioNotice: undefined } : x)))
      await speak(m.text, messageId, controller.signal)
      if (!controller.signal.aborted) finish()
    },
    [finish, speak],
  )

  useEffect(() => {
    askRef.current = ask
  }, [ask])

  const cleanupStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    if (stopTimerRef.current !== null) window.clearTimeout(stopTimerRef.current)
    stopTimerRef.current = null
  }, [])

  const startRecording = useCallback(async () => {
    if (!voiceInputSupported()) {
      setError({ message: 'Voice questions are not supported in this browser. Type your question instead.', retry: null })
      setPhaseSync('error')
      return
    }
    abortRef.current?.abort()
    player.stop()
    onRecordingStart?.()
    setError(null)
    setPendingTranscript(null)
    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch (err) {
      setError({ message: micErrorMessage(err), retry: null })
      setPhaseSync('error')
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
        setPhaseSync('error')
        return
      }
      const controller = new AbortController()
      abortRef.current = controller
      setPhaseSync('transcribing')
      try {
        const { transcript } = await transcribe(blob, controller.signal)
        if (controller.signal.aborted) return
        if (!transcript.trim()) {
          setError({ message: 'I didn’t catch that. Try again, or type your question.', retry: null })
          setPhaseSync('error')
          return
        }
        if (reviewTranscript) {
          const clean = transcript.trim()
          setPendingTranscript(clean)
          onTranscriptReadyRef.current?.(clean)
          finish()
          return
        }
        await ask(transcript, true)
      } catch (err) {
        if (controller.signal.aborted) return
        setError({
          message: err instanceof ApiClientError ? err.message : 'Transcription failed.',
          retry: null,
        })
        setPhaseSync('error')
      }
    }
    recorderRef.current = recorder
    recorder.start()
    setPhaseSync('recording')
    stopTimerRef.current = window.setTimeout(() => {
      if (recorder.state === 'recording') recorder.stop()
    }, MAX_RECORDING_MS)
  }, [ask, cleanupStream, finish, onRecordingStart, player, reviewTranscript, setPhaseSync])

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
    if (browserSpeechAvailable()) window.speechSynthesis.cancel()
    setError(null)
    setPendingTranscript(null)
    finish()
  }, [cleanupStream, finish, player])

  const replayAnswer = useCallback(async () => {
    const text = lastAnswerRef.current
    if (!text) return
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    const id = messagesRef.current.findLast((m) => m.role === 'ecto')?.id ?? -1
    await speak(text, id, controller.signal)
    if (!controller.signal.aborted) finish()
  }, [finish, speak])

  const stopAudio = useCallback(() => {
    abortRef.current?.abort()
    player.stop()
    if (browserSpeechAvailable()) window.speechSynthesis.cancel()
    finish()
  }, [finish, player])

  // Stop active playback/recording when switching lessons.
  useEffect(() => {
    if (prevLessonIdRef.current !== undefined && lessonId !== prevLessonIdRef.current) {
      cancel()
    }
    prevLessonIdRef.current = lessonId
  }, [cancel, lessonId])

  const playerRef = useRef(player)
  const cleanupStreamRef = useRef(cleanupStream)
  useEffect(() => {
    playerRef.current = player
    cleanupStreamRef.current = cleanupStream
  }, [cleanupStream, player])

  useEffect(
    () => () => {
      abortRef.current?.abort()
      const recorder = recorderRef.current
      recorderRef.current = null
      if (recorder && recorder.state === 'recording') recorder.stop()
      cleanupStreamRef.current()
      playerRef.current.stop()
    },
    [],
  )

  return {
    phase,
    messages,
    error,
    pendingTranscript,
    setPendingTranscript,
    level: player.level,
    volume: player.volume,
    playbackRate: player.playbackRate,
    setVolume: player.setVolume,
    setPlaybackRate: player.setPlaybackRate,
    hasAnswer: messages.some((m) => m.role === 'ecto'),
    connection,
    voiceAvailable,
    ask,
    retryLive,
    retryVoice,
    speakWithBrowser,
    startRecording,
    stopRecording,
    cancel,
    replayAnswer,
    stopAudio,
  }
}
