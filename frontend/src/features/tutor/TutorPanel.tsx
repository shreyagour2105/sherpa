import type { TutorAnswerOrigin, TutorContext } from '@sherpa/shared'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Ecto } from '../ecto/Ecto'
import { ectoMood } from '../ecto/ectoMood'
import { suggestedQuestions } from './suggestedQuestions'
import { browserSpeechAvailable, useTutor, voiceInputSupported, type AiConnection, type TutorMessage, type TutorPhase } from './useTutor'

const PHASE_LABEL: Record<TutorPhase, string> = {
  idle: '',
  recording: 'Listening… press Stop when you’re done',
  transcribing: 'Transcribing your question…',
  thinking: 'Ecto is thinking…',
  generating_speech: 'Generating speech…',
  buffering: 'Buffering audio…',
  speaking: 'Ecto is answering aloud',
  error: '',
}

export interface TutorPanelProps {
  getContext: () => TutorContext
  /** Context snapshot for rendering suggestions (re-rendered as the lesson changes). */
  context: TutorContext
  onRecordingStart?: () => void
  onSessionIdle?: () => void
  onPhaseChange?: (phase: TutorPhase) => void
}

const CONNECTION: Record<Exclude<AiConnection, 'unknown'>, { label: string; dot: string }> = {
  online: { label: 'Online AI', dot: 'bg-[var(--accent)]' },
  reconnecting: { label: 'Reconnecting…', dot: 'bg-[#c9a227]' },
  offline: { label: 'Reviewed offline guidance', dot: 'bg-[#9a8f7a]' },
}

/** Why an answer came from reviewed offline guidance, and what the learner can do about it. */
function Notice({ m, onRetry, disabled }: { m: TutorMessage; onRetry: () => void; disabled: boolean }) {
  const n = m.notice
  if (!n) return null
  return (
    <div className="mt-1.5 rounded border border-[var(--ink)]/10 bg-[var(--surface)]/70 px-2 py-1.5 text-[11px] leading-snug text-[var(--ink)]/85">
      <p>
        {n.message}
        {n.retryAfterSeconds ? ` Try again in about ${n.retryAfterSeconds} s.` : ''}
      </p>
      {n.retryable && m.question && (
        <button type="button" onClick={onRetry} disabled={disabled} className="mt-1 cursor-pointer font-semibold text-[var(--accent-strong)] underline-offset-2 hover:underline disabled:cursor-not-allowed disabled:opacity-50">
          Try live AI again
        </button>
      )}
    </div>
  )
}

function SourceTag({ source, origin }: { source: 'live' | 'fallback'; origin?: TutorAnswerOrigin }) {
  if (source === 'live') {
    const label =
      origin === 'live_gemini'
        ? 'Live Gemini answer'
        : origin === 'live_bedrock'
          ? 'Live Bedrock answer'
          : origin === 'fallback_provider'
            ? 'Fallback AI provider'
            : 'Live AI answer'
    return <span className="text-[10px] text-[var(--ink)]/75">{label}</span>
  }
  const label = origin === 'unavailable_fallback' ? 'AI unavailable — offline notice' : 'Offline reviewed answer'
  return <span className="rounded bg-[var(--paper)] px-1 text-[10px] font-medium text-[var(--warn-ink)]">{label}</span>
}

export function TutorPanel({ getContext, context, onRecordingStart, onSessionIdle, onPhaseChange }: TutorPanelProps) {
  const [open, setOpen] = useState(false)
  const [speakAnswers, setSpeakAnswers] = useState(true)
  const [detailed, setDetailed] = useState(false)
  const [reviewTranscript, setReviewTranscript] = useState(false)
  const [draft, setDraft] = useState('')
  const reduceMotion = useReducedMotion()
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const listRef = useRef<HTMLOListElement>(null)
  const pressStartRef = useRef<number | null>(null)
  const panelId = useId()
  const tutor = useTutor({
    getContext,
    speakAnswers,
    detailed,
    reviewTranscript,
    onTranscriptReady: (text) => {
      setDraft(text)
      inputRef.current?.focus()
    },
    lessonId: context.lessonId,
    onRecordingStart,
    onSessionIdle,
  })
  const conn = tutor.connection === 'unknown' ? null : CONNECTION[tutor.connection]
  const busy = tutor.phase === 'transcribing' || tutor.phase === 'thinking' || tutor.phase === 'generating_speech' || tutor.phase === 'buffering'
  const canVoice = voiceInputSupported()

  useEffect(() => {
    onPhaseChange?.(tutor.phase)
  }, [onPhaseChange, tutor.phase])

  useEffect(() => {
    listRef.current?.lastElementChild?.scrollIntoView?.({ block: 'nearest' })
  }, [tutor.messages.length])

  useEffect(() => {
    if (open) inputRef.current?.focus()
  }, [open])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!draft.trim() || busy) return
    void tutor.ask(draft)
    setDraft('')
  }

  const mood = ectoMood({
    lessonStatus: context.lessonStatus,
    tutor: tutor.phase,
    speaking: false,
    demonstrating: false,
    hasMistake: false,
  })

  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-50 flex flex-col items-end gap-2">
      <AnimatePresence>
        {open && (
          <motion.section
            id={panelId}
            aria-label="Ask Ecto"
            className="pointer-events-auto flex max-h-[min(560px,calc(100vh-6rem))] w-[min(380px,calc(100vw-2rem))] flex-col overflow-hidden rounded-xl border border-[var(--ink)]/15 bg-[var(--surface)] shadow-[0_12px_40px_-12px_rgba(37,41,35,0.35)]"
            initial={reduceMotion ? false : { opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.16 }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setOpen(false)
            }}
          >
            <header className="flex items-center justify-between gap-2 border-b border-[var(--ink)]/10 px-3 py-2">
              <div className="flex items-center gap-2">
                <Ecto size={28} mood={mood} mouth={tutor.level} />
                <div className="leading-tight">
                  <h2 className="text-sm font-semibold">Ask Ecto</h2>
                  <p className="text-[11px] text-[var(--ink)]/75">Knows your step: {context.stepTitle}</p>
                  <p role="status" className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[10px] text-[var(--ink)]/80">
                    {conn && (
                      <span className="flex items-center gap-1">
                        <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${conn.dot}`} />
                        {conn.label}
                      </span>
                    )}
                    {speakAnswers && !tutor.voiceAvailable && <span>· Voice unavailable</span>}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <div className="flex flex-col">
                  <label className="flex cursor-pointer items-center gap-1.5 rounded px-1.5 py-0.5 text-[11px] text-[var(--ink)]/80 hover:bg-[var(--paper)]">
                    <input type="checkbox" checked={speakAnswers} onChange={(e) => setSpeakAnswers(e.target.checked)} className="accent-[var(--accent)]" />
                    Speak answers
                  </label>
                  <label className="flex cursor-pointer items-center gap-1.5 rounded px-1.5 py-0.5 text-[11px] text-[var(--ink)]/80 hover:bg-[var(--paper)]">
                    <input type="checkbox" checked={detailed} onChange={(e) => setDetailed(e.target.checked)} className="accent-[var(--accent)]" />
                    Detailed answers
                  </label>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="cursor-pointer rounded px-2 py-1 text-sm text-[var(--ink)]/70 hover:bg-[var(--paper)]"
                  aria-label="Close Ask Ecto"
                >
                  ✕
                </button>
              </div>
            </header>

            <ol ref={listRef} className="flex-1 space-y-2 overflow-y-auto px-3 py-3" aria-live="polite" aria-label="Conversation">
              {tutor.messages.length === 0 && (
                <li className="text-xs leading-relaxed text-[var(--ink)]/70">
                  Ask about the step you’re on. Your work stays exactly where it is.
                </li>
              )}
              {tutor.messages.map((m) => (
                <li key={m.id} className={m.role === 'learner' ? 'flex justify-end' : 'flex justify-start'}>
                  <div
                    className={[
                      'max-w-[85%] rounded-lg px-2.5 py-1.5 text-sm leading-relaxed',
                      m.role === 'learner' ? 'bg-[var(--ink)] text-[var(--paper)]' : 'bg-[var(--paper)] text-[var(--ink)]',
                    ].join(' ')}
                  >
                    <span className="sr-only">{m.role === 'learner' ? 'You asked: ' : 'Ecto: '}</span>
                    {m.text}
                    {m.role === 'learner' && m.viaVoice && <span className="ml-1 text-[10px] opacity-70">(spoken)</span>}
                    {m.role === 'ecto' && (
                      <>
                        <div className="mt-1 flex flex-wrap items-center gap-2">
                          {m.source && <SourceTag source={m.source} origin={m.origin} />}
                          {m.audioUnavailable && (
                            <span className="flex flex-wrap items-center gap-2 text-[10px] text-[var(--ink)]/80">
                              {m.audioNotice ?? 'Spoken answer unavailable'} —
                              <button type="button" onClick={() => void tutor.retryVoice(m.id)} className="cursor-pointer font-semibold text-[var(--accent-strong)] hover:underline">
                                Retry voice
                              </button>
                              {browserSpeechAvailable() && (
                                <button type="button" onClick={() => tutor.speakWithBrowser(m.text)} className="cursor-pointer font-semibold text-[var(--accent-strong)] hover:underline">
                                  Read with browser voice
                                </button>
                              )}
                            </span>
                          )}
                        </div>
                        <Notice m={m} onRetry={() => tutor.retryLive(m.id)} disabled={busy} />
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ol>

            <div className="border-t border-[var(--ink)]/10 px-3 py-2">
              <p role="status" aria-label="Tutor status" className="min-h-4 text-[11px] text-[var(--accent-strong)]">
                {PHASE_LABEL[tutor.phase]}
              </p>
              {tutor.error && (
                <div role="alert" className="mb-2 flex items-start justify-between gap-2 rounded border border-red-200 bg-red-50 px-2 py-1.5 text-xs text-red-800">
                  <span>{tutor.error.message}</span>
                  {tutor.error.retry && (
                    <button type="button" onClick={tutor.error.retry} className="shrink-0 cursor-pointer font-semibold underline">
                      Retry
                    </button>
                  )}
                </div>
              )}

              {tutor.phase !== 'recording' && (
                <div className="mb-2 flex flex-wrap gap-1.5" aria-label="Suggested questions">
                  {suggestedQuestions(context).map((q) => (
                    <button
                      key={q}
                      type="button"
                      disabled={busy}
                      onClick={() => void tutor.ask(q)}
                      className="cursor-pointer rounded-full border border-[var(--ink)]/15 px-2.5 py-1 text-xs text-[var(--ink)] hover:border-[var(--accent)] hover:bg-[var(--sage)]/40 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              )}

              <form onSubmit={submit} className="flex items-end gap-1.5">
                <label htmlFor={`${panelId}-q`} className="sr-only">
                  Type a question for Ecto
                </label>
                <textarea
                  id={`${panelId}-q`}
                  ref={inputRef}
                  rows={1}
                  maxLength={1000}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) submit(e)
                  }}
                  placeholder={tutor.pendingTranscript ? 'Edit your transcription…' : 'Type a question…'}
                  className="max-h-24 min-h-9 flex-1 resize-none rounded-md border border-[var(--ink)]/20 px-2.5 py-2 text-sm outline-none focus-visible:border-[var(--accent)] focus-visible:ring-2 focus-visible:ring-[var(--accent)]/30"
                />
                {tutor.phase === 'recording' ? (
                  <button
                    type="button"
                    onClick={tutor.stopRecording}
                    className="h-9 cursor-pointer rounded-md bg-red-700 px-3 text-xs font-semibold text-white hover:bg-red-800"
                  >
                    Stop
                  </button>
                ) : (
                  <button
                    type="button"
                    onPointerDown={() => {
                      pressStartRef.current = Date.now()
                    }}
                    onPointerUp={() => {
                      const started = pressStartRef.current
                      pressStartRef.current = null
                      if (started && Date.now() - started > 350 && tutor.phase === 'recording') {
                        tutor.stopRecording()
                      }
                    }}
                    onClick={() => void tutor.startRecording()}
                    disabled={busy || !canVoice}
                    title={canVoice ? 'Click to record or hold for push-to-talk' : 'Voice input is not supported in this browser'}
                    className="h-9 cursor-pointer rounded-md border border-[var(--ink)]/20 px-2.5 text-xs font-medium hover:bg-[var(--paper)] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <span aria-hidden="true">🎙</span> Voice
                  </button>
                )}
                <button
                  type="submit"
                  disabled={busy || !draft.trim()}
                  className="h-9 cursor-pointer rounded-md bg-[var(--ink)] px-3 text-xs font-semibold text-[var(--paper)] hover:bg-[var(--ink-hover)] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Ask
                </button>
              </form>

              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                <button
                  type="button"
                  onClick={() => void tutor.replayAnswer()}
                  disabled={!tutor.hasAnswer || busy || tutor.phase === 'recording'}
                  className="cursor-pointer text-[var(--accent-strong)] underline-offset-2 hover:underline disabled:cursor-not-allowed disabled:text-[var(--ink)]/40 disabled:no-underline"
                >
                  Replay answer
                </button>
                <button
                  type="button"
                  onClick={tutor.stopAudio}
                  disabled={tutor.phase !== 'speaking' && tutor.phase !== 'generating_speech' && tutor.phase !== 'buffering'}
                  className="cursor-pointer text-[var(--accent-strong)] underline-offset-2 hover:underline disabled:cursor-not-allowed disabled:text-[var(--ink)]/40 disabled:no-underline"
                >
                  Stop audio
                </button>
                <label className="flex cursor-pointer items-center gap-1 text-[var(--ink)]/75">
                  <input
                    type="checkbox"
                    checked={reviewTranscript}
                    onChange={(e) => setReviewTranscript(e.target.checked)}
                    className="accent-[var(--accent)]"
                  />
                  Edit voice
                </label>
                {speakAnswers && (
                  <div className="ml-auto flex items-center gap-1.5 text-[var(--ink)]/75">
                    <label className="sr-only" htmlFor={`${panelId}-vol`}>
                      Volume
                    </label>
                    <input
                      id={`${panelId}-vol`}
                      type="range"
                      min={0}
                      max={1}
                      step={0.1}
                      value={tutor.volume}
                      onChange={(e) => tutor.setVolume(Number(e.target.value))}
                      aria-label="Voice volume"
                      className="w-12 accent-[var(--accent)]"
                    />
                    <select
                      aria-label="Playback speed"
                      value={tutor.playbackRate}
                      onChange={(e) => tutor.setPlaybackRate(Number(e.target.value))}
                      className="rounded border border-[var(--ink)]/15 bg-[var(--surface)] px-1 py-0.5 text-[10px]"
                    >
                      <option value={0.85}>0.85x</option>
                      <option value={1}>1x</option>
                      <option value={1.25}>1.25x</option>
                      <option value={1.5}>1.5x</option>
                    </select>
                  </div>
                )}
                {(busy || tutor.phase === 'recording') && (
                  <button type="button" onClick={tutor.cancel} className="cursor-pointer text-[var(--ink)]/70 hover:underline">
                    Cancel
                  </button>
                )}
              </div>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className="pointer-events-auto flex cursor-pointer items-center gap-2 rounded-full border border-[var(--ink)]/15 bg-[var(--ink)] py-1.5 pl-1.5 pr-4 text-sm font-medium text-[var(--paper)] shadow-[0_8px_24px_-10px_rgba(37,41,35,0.6)] hover:bg-[var(--ink-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
      >
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--surface)]">
          <Ecto size={22} mood={mood} mouth={tutor.level} />
        </span>
        {tutor.phase === 'recording' ? 'Listening…' : busy ? 'Thinking…' : open ? 'Hide Ecto' : 'Ask Ecto'}
      </button>
    </div>
  )
}
